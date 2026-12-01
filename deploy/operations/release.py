#!/usr/bin/python3 -I
"""Root-owned, fixed-purpose receiver for a CI-built website and CMS release."""
import contextlib
import datetime
import fcntl
import http.client
import importlib.util
import io
import json
import os
from pathlib import Path
import pwd
import re
import resource
import shutil
import signal
import ssl
import subprocess
import sys
import tempfile
import time
import urllib.request
from dataclasses import dataclass

sys.dont_write_bytecode = True


def tool(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


HERE = Path(__file__).resolve().parent
archive_tool = tool('release_archive', HERE / 'release_archive.py')
snapshot = tool('release_snapshot', HERE / 'snapshot.py')
static_verify = tool('release_static_verify', HERE.parent / 'verify-archive.py')
REPOSITORY = 'XiaoSiKe/01PLAYER-website'


class Superseded(Exception):
    pass


def parse_command(value):
    match = re.fullmatch(r'publish-full ([a-f0-9]{40}) ([a-f0-9]{64})', value)
    if not match:
        raise ValueError('仅允许发布完整 CI 制品')
    return match.groups()


def log(message):
    try:
        print(message, flush=True)
    except BrokenPipeError:
        pass


def github(path):
    request = urllib.request.Request('https://api.github.com/repos/' + REPOSITORY + path,
                                     headers={'User-Agent': '01player-release', 'Accept': 'application/vnd.github+json'})
    with urllib.request.urlopen(request, timeout=20) as response:
        data = response.read(2 * 1024 * 1024 + 1)
    if len(data) > 2 * 1024 * 1024:
        raise ValueError('GitHub 来源响应过大')
    return json.loads(data)


def authorize(commit):
    if github('/git/ref/heads/main')['object']['sha'] != commit:
        raise Superseded('该提交已被更新的 main 替代')
    runs = github('/actions/runs?event=push&head_sha=' + commit + '&per_page=20')['workflow_runs']
    runs = [run for run in runs if run['path'] == '.github/workflows/ci.yml' and run['head_branch'] == 'main']
    if not runs:
        raise ValueError('未找到该 main 提交的检查工作流')
    run = max(runs, key=lambda item: item['id'])
    jobs = github('/actions/runs/' + str(run['id']) + '/jobs?per_page=100')['jobs']
    required = ['Build and verify website', 'Verify operations, publishing and registration integration']
    if any(not any(job['name'] == name and job['conclusion'] == 'success' for job in jobs) for name in required):
        raise ValueError('官网或后台检查尚未通过')
    if not any(job['name'].endswith('Build Linux runtime outside production') and job['conclusion'] == 'success' for job in jobs):
        raise ValueError('独立 Linux 完整制品检查尚未通过')


@dataclass
class Paths:
    runtime: Path = Path('/opt/01player-runtime')
    data: Path = Path('/var/lib/01player-runtime')
    backups: Path = Path('/var/backups/01player-runtime')
    control: Path = Path('/var/lib/01player-release')
    gate: Path = Path('/var/lib/01player-release/maintenance')
    static: Path = Path('/var/www/01aiclub')
    static_script: Path = Path('/usr/local/lib/01aiclub/release.sh')


def point(link, target):
    temporary = link.with_name('.' + link.name + '-' + str(os.getpid()))
    temporary.symlink_to(target)
    temporary.replace(link)


def current(link, releases):
    if not link.is_symlink():
        raise ValueError('正式 current 必须是符号链接')
    target = link.resolve(strict=True)
    if target.parent != releases.resolve() or not target.is_dir():
        raise ValueError('正式发布指针越界')
    return target


def command(args, timeout=180):
    result = subprocess.run([str(value) for value in args], stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, text=True, timeout=timeout)
    if result.returncode:
        raise RuntimeError(str(args[0]) + ' 执行失败：' + result.stdout[-1800:])
    if result.stdout.strip():
        log(result.stdout.strip())


def preserve_data(backup, data):
    before = json.loads((backup / 'data/community/community.json').read_text())
    after = json.loads((data / 'community/community.json').read_text())
    for name in ['registrationSecret', 'instanceId']:
        if before[name] != after[name]:
            raise ValueError('迁移改变了社区实例或回执签名密钥')
    for name in ['users', 'events', 'projects', 'recruitments']:
        if not {row['id'] for row in before.get(name, [])}.issubset({row['id'] for row in after.get(name, [])}):
            raise ValueError('迁移丢失业务记录：' + name)
    import sqlite3
    with sqlite3.connect('file:' + str(data / 'cms/cms.sqlite') + '?mode=ro', uri=True) as db:
        with sqlite3.connect('file:' + str(backup / 'data/cms/cms.sqlite') + '?mode=ro', uri=True) as old:
            if not set(old.execute('select id from staff')).issubset(set(db.execute('select id from staff'))):
                raise ValueError('迁移丢失运营账号')
        if db.execute('pragma quick_check').fetchone() != ('ok',):
            raise ValueError('CMS 数据库校验失败')
    with sqlite3.connect('file:' + str(data / 'community/community.json.registrations.sqlite') + '?mode=ro', uri=True) as db:
        if db.execute('pragma quick_check').fetchone() != ('ok',):
            raise ValueError('报名数据库校验失败')
        if not {row['id'] for row in before['registrations']}.issubset({row[0] for row in db.execute('select id from registrations')}):
            raise ValueError('迁移丢失报名记录')


def local_get(path):
    # Keep certificate/SNI validation while bypassing the public maintenance gate.
    class LocalHTTPS(http.client.HTTPSConnection):
        def connect(self):
            import socket
            raw = socket.create_connection(('127.0.0.1', 443), self.timeout)
            self.sock = self._context.wrap_socket(raw, server_hostname=self.host)
    connection = LocalHTTPS('club.01aiedu.com', timeout=8, context=ssl.create_default_context())
    try:
        connection.request('GET', path, headers={'Cache-Control': 'no-cache'})
        response = connection.getresponse()
        data = response.read(2 * 1024 * 1024 + 1)
        if len(data) > 2 * 1024 * 1024:
            raise ValueError('健康检查响应过大')
        return response.status, data, dict(response.getheaders())
    finally:
        connection.close()


def health(commit, require_revision=True):
    for attempt in range(60):
        try:
            status, data, _ = local_get('/version.json')
            version = json.loads(data)
            if status != 200 or version.get('commit') != commit or version.get('source') == 'working-tree-snapshot':
                raise ValueError('静态版本不匹配')
            status, data, _ = local_get('/api/community/health')
            api = json.loads(data)
            if status != 200 or api.get('service') != '01player-community' or api.get('status') != 'ok' or api.get('demo') is not False or (require_revision and api.get('revision') != commit):
                raise ValueError('业务运行时版本不匹配')
            status, data, _ = local_get('/cms-api/staff/me')
            if status != 200 or json.loads(data).get('user'):
                raise ValueError('后台匿名会话检查失败')
            if local_get('/cms-api/staff?limit=1')[0] not in [401, 403]:
                raise ValueError('后台账号目录未受保护')
            status, data, _ = local_get('/admin/login')
            if status != 200 or b'data-staff-login' not in data:
                raise ValueError('后台登录页未就绪')
            return
        except (OSError, ValueError, http.client.HTTPException):
            if attempt == 59:
                raise
            time.sleep(1)


def verify_candidate(archive, stage, commit):
    archive_tool.extract(archive, stage)
    (stage / 'dist').mkdir()
    with contextlib.redirect_stdout(io.StringIO()):
        static_verify.verify(stage / 'static-release.tgz', stage / 'dist')
    version = json.loads((stage / 'dist/version.json').read_text())
    if version['commit'] != commit or (stage / 'cms/.nvmrc').read_text().strip() != '24.22.3':
        raise ValueError('制品提交或 Node 版本不匹配')
    stage.chmod(0o755)


class Publisher:
    def __init__(self, paths, run=command, authority=authorize, check=health):
        self.paths, self.run, self.authority, self.check = paths, run, authority, check

    def services(self, action):
        self.run(['systemctl', action, '01player-cms', '01player-community'])

    def static_publish(self, archive):
        self.run(['runuser', '-u', '01aiclub-deploy', '--', self.paths.static_script, archive])

    def static_rollback(self, previous):
        self.run(['runuser', '-u', '01aiclub-deploy', '--', self.paths.static_script, '--rollback', previous.name])

    def restore(self, backup, attempt):
        data = self.paths.data
        restored = data.with_name(data.name + '-restore-' + attempt)
        failed = self.paths.backups / ('failed-data-' + attempt)
        snapshot.create(backup, restored, None, True)
        user = pwd.getpwnam('01player-runtime')
        for directory, folders, files in os.walk(restored):
            os.chown(directory, user.pw_uid, user.pw_gid)
            for name in folders + files:
                os.chown(Path(directory) / name, user.pw_uid, user.pw_gid, follow_symlinks=False)
        data.rename(failed)
        restored.rename(data)

    def publish(self, archive, commit, digest):
        paths = self.paths
        attempt = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ') + '-' + str(os.getpid())
        releases = paths.runtime / 'releases'
        old_runtime = current(paths.runtime / 'current', releases)
        old_static = current(paths.static / 'current', paths.static / 'releases')
        old_static_previous = (paths.static / 'previous').resolve() if (paths.static / 'previous').is_symlink() else None
        if json.loads((old_runtime / 'dist/version.json').read_text())['commit'] == commit:
            self.authority(commit)
            self.check(commit)
            log('已发布且健康：' + commit)
            return
        stage = Path(tempfile.mkdtemp(prefix='.incoming-', dir=releases))
        try:
            verify_candidate(archive, stage, commit)
            identity = commit + '-' + digest[:12]
            candidate = releases / identity
            if candidate.exists():
                metadata = json.loads((candidate / 'release.json').read_text())
                if metadata != {'commit': commit, 'sha256': digest}:
                    raise ValueError('同一制品目录的来源不匹配')
                shutil.rmtree(stage)
            else:
                (stage / 'release.json').write_text(json.dumps({'commit': commit, 'sha256': digest}))
                stage.rename(candidate)
            self.authority(commit)
            if old_runtime == candidate:
                self.check(commit)
                log('已发布且健康：' + commit)
                return
            backup = paths.backups / (attempt + '-' + commit)
            paths.gate.parent.mkdir(parents=True, exist_ok=True)
            paths.gate.touch(mode=0o600, exist_ok=False)
            stopped = saved = False
            try:
                stopped = True
                self.services('stop')
                snapshot.create(paths.data, backup, str(old_runtime), False)
                snapshot.verify(backup)
                saved = True
                point(paths.runtime / 'current', candidate)
                self.run(['systemctl', 'start', '01player-cms-migrate'], timeout=330)
                preserve_data(backup, paths.data)
                self.static_publish(candidate / 'static-release.tgz')
                self.services('start')
                self.check(commit)
                point(paths.runtime / 'previous', old_runtime)
            except BaseException:
                # The gate stays closed until code AND data recovery complete.
                self.services('stop')
                self.static_rollback(old_static)
                if old_static_previous:
                    point(paths.static / 'previous', old_static_previous)
                elif (paths.static / 'previous').is_symlink():
                    (paths.static / 'previous').unlink()
                point(paths.runtime / 'current', old_runtime)
                if saved:
                    self.restore(backup, attempt)
                if stopped:
                    self.services('start')
                    old_commit = json.loads((old_static / 'version.json').read_text())['commit']
                    self.check(old_commit, require_revision=False)
                paths.gate.unlink()
                log('完整发布失败，官网、运行时与配套数据已恢复。')
                raise
            else:
                paths.gate.unlink()
                (paths.control / 'successful').mkdir(parents=True, exist_ok=True)
                (paths.control / 'successful' / identity).write_text(json.dumps({
                    'commit': commit, 'backup': str(backup), 'runtime': str(candidate),
                    'static': str((paths.static / 'current').resolve()),
                    'previousRuntime': str(old_runtime), 'previousStatic': str(old_static)}))
                log('官网与后台已共同发布：' + commit)
                try:
                    self.prune()
                except OSError:
                    log('发布已完成，旧代码制品清理需管理员检查。')
        finally:
            if stage.exists():
                shutil.rmtree(stage)

    def prune(self):
        paths = self.paths
        protected = {link.resolve() for link in [paths.runtime / 'current', paths.runtime / 'previous'] if link.is_symlink()}
        records = sorted((paths.control / 'successful').iterdir(), key=lambda item: item.stat().st_mtime, reverse=True)
        for record in records[5:]:
            if not re.fullmatch('[a-f0-9]{40}-[a-f0-9]{12}', record.name):
                continue
            candidate = paths.runtime / 'releases' / record.name
            if candidate not in protected and candidate.is_dir() and not candidate.is_symlink():
                shutil.rmtree(candidate)


def main():
    if os.geteuid() != 0 or len(sys.argv) != 2:
        raise ValueError('发布入口仅允许固定的 sudo 调用')
    commit, digest = parse_command(sys.argv[1])
    resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 ** 2, 512 * 1024 ** 2))
    os.nice(10)
    signal.signal(signal.SIGHUP, signal.SIG_IGN)
    def interrupted(_signal, _frame):
        raise RuntimeError('发布进程收到终止信号')
    signal.signal(signal.SIGTERM, interrupted)
    paths = Paths()
    static_root = subprocess.check_output(['/usr/bin/python3', '/usr/local/lib/01aiclub/static-site.py',
                                           '/etc/01PLAYER/static-root'], text=True).strip()
    paths.static = Path(static_root)
    paths.control.mkdir(mode=0o755, parents=True, exist_ok=True)
    with (paths.control / 'deploy.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        data_size = 0
        for path in paths.data.rglob('*'):
            if path.is_symlink():
                raise ValueError('业务数据目录包含链接，先核对备份归属')
            if path.is_file():
                data_size += path.stat().st_size
        if shutil.disk_usage(paths.runtime).free < 6 * 1024 ** 3 + 2 * data_size:
            raise ValueError('空间不足以接收制品、保留恢复点并完成回退')
        with tempfile.TemporaryDirectory(prefix='receive-', dir=paths.control) as directory:
            archive = Path(directory) / 'release.tgz'
            archive_tool.receive(sys.stdin.buffer, archive, digest)
            Publisher(paths).publish(archive, commit, digest)


if __name__ == '__main__':
    try:
        main()
    except Superseded as error:
        log(str(error))
        sys.exit(75)
    except (Exception, KeyboardInterrupt) as error:
        log('完整发布失败：' + str(error))
        sys.exit(1)
