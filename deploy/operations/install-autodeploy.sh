#!/bin/bash
# Run by the server administrator from a reviewed deploy/ directory. Never builds applications.
set -euo pipefail
[[ $(id -u) == 0 ]] || { echo '请由服务器管理员安装受限发布入口。' >&2; exit 1; }
source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
library=/usr/local/lib/01player-release
[[ ! -e /var/lib/01player-release/maintenance ]] || { echo '先恢复未完成的发布。' >&2; exit 1; }
test -d /opt/01player-runtime/releases
test -s /etc/01PLAYER/static-root
backup=$(mktemp -d /var/backups/01player-autodeploy-install.XXXXXXXX)
chmod 0700 "$backup"
install -d -m 0755 "$library/operations" /var/lib/01player-release /etc/01player-runtime/enabled
exec 9>/var/lib/01player-release/deploy.lock
flock -w 60 9
gate=/etc/01player-runtime/enabled/00-release-maintenance.conf
if [[ -e "$gate" ]]; then cp -a "$gate" "$backup/maintenance.conf"; fi
if [[ -e /etc/sudoers.d/01player-release ]]; then cp -a /etc/sudoers.d/01player-release "$backup/sudoers.old"; fi
rollback_install() {
    result=$?
    if (( result != 0 )); then
        for name in 01player-cms.service 01player-cms-migrate.service; do
            if [[ -f "$backup/$name" ]]; then cp -a "$backup/$name" "/etc/systemd/system/$name"; fi
        done
        if [[ -e "$backup/maintenance.conf" ]]; then cp -a "$backup/maintenance.conf" "$gate"; else rm -f "$gate"; fi
        if [[ -e "$backup/sudoers.old" ]]; then cp -a "$backup/sudoers.old" /etc/sudoers.d/01player-release; else rm -f /etc/sudoers.d/01player-release; fi
        if [[ -e "$backup/authorized_keys" ]]; then
            deploy_home=$(getent passwd 01aiclub-deploy | cut -d: -f6)
            cat "$backup/authorized_keys" > "$deploy_home/.ssh/authorized_keys"
        fi
        systemctl daemon-reload
        if nginx -t; then systemctl reload nginx; fi
    fi
    exit "$result"
}
trap rollback_install EXIT
for name in release.py release_archive.py snapshot.py; do
    install -m 0755 "$source_dir/operations/$name" "$library/operations/$name"
done
install -m 0755 "$source_dir/verify-archive.py" "$library/verify-archive.py"
install -m 0755 "$source_dir/operations/ssh-entry.sh" "$library/ssh-entry.sh"
for name in 01player-cms.service 01player-cms-migrate.service; do
    cp -a "/etc/systemd/system/$name" "$backup/"
    install -m 0644 "$source_dir/operations/$name" "/etc/systemd/system/$name"
done
install -m 0644 "$source_dir/operations/maintenance.conf" "$gate"
if ! nginx -t; then
    if [[ -e "$backup/maintenance.conf" ]]; then cp -a "$backup/maintenance.conf" "$gate"; else rm -f "$gate"; fi
    exit 1
fi
printf '%s\n' '01aiclub-deploy ALL=(root) NOPASSWD: /usr/local/lib/01player-release/operations/release.py' > "$backup/sudoers"
chmod 0440 "$backup/sudoers"
visudo -cf "$backup/sudoers"
install -m 0440 "$backup/sudoers" /etc/sudoers.d/01player-release
python3 - "$source_dir/ci-deploy-key.pub" "$backup" <<'PY'
from pathlib import Path
import os,pwd,sys
key = Path(sys.argv[1]).read_text().split()[:2]
home = Path(pwd.getpwnam('01aiclub-deploy').pw_dir)
authorized = home/'.ssh/authorized_keys'
before = authorized.read_text()
lines = before.splitlines()
matches = [index for index,line in enumerate(lines) if (' '.join(key)) in line]
if len(matches)!=1 or 'restrict,' not in lines[matches[0]]:
    raise RuntimeError('未找到唯一的现行受限 CI 公钥')
index=matches[0]
old='command="/usr/local/lib/01aiclub/receive-release.sh"'
new='command="/usr/local/lib/01player-release/ssh-entry.sh"'
if old not in lines[index] and new not in lines[index]:
    raise RuntimeError('现行 CI 强制命令不匹配')
Path(sys.argv[2],'authorized_keys').write_text(before)
lines[index]=lines[index].replace(old,new)
temporary=authorized.with_name('authorized_keys.new')
temporary.write_text('\n'.join(lines)+'\n');temporary.chmod(0o600)
stat=authorized.stat();os.chown(temporary,stat.st_uid,stat.st_gid)
temporary.replace(authorized)
PY
systemctl daemon-reload
systemctl reload nginx
printf '受限完整发布入口已安装；原配置备份：%s\n' "$backup"
