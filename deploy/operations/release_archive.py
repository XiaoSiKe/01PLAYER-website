"""Bounded extraction of a CI-built application archive. Never execute archive content."""
import hashlib
import os
from pathlib import Path, PurePosixPath
import shutil
import tarfile

MAX_COMPRESSED = 1024 ** 3
MAX_EXPANDED = 4 * 1024 ** 3
TOP_LEVEL = {'package.json', 'server', 'src', 'public', 'cms', 'deploy', 'static-release.tgz'}


def sha256(path):
    value = hashlib.sha256()
    with Path(path).open('rb') as source:
        for block in iter(lambda: source.read(1024 * 1024), b''):
            value.update(block)
    return value.hexdigest()


def receive(source, destination, expected):
    value, count = hashlib.sha256(), 0
    with Path(destination).open('xb') as output:
        while block := source.read(1024 * 1024):
            count += len(block)
            if count > MAX_COMPRESSED:
                raise ValueError('发布归档超过 1 GiB')
            value.update(block)
            output.write(block)
        output.flush()
        os.fsync(output.fileno())
    if not count or value.hexdigest() != expected:
        raise ValueError('发布归档 SHA-256 不匹配')


def extract(archive, destination):
    destination = Path(destination)
    if not destination.is_dir() or destination.is_symlink() or any(destination.iterdir()):
        raise ValueError('候选目录必须为空且不能是链接')
    with tarfile.open(archive, 'r:gz') as bundle:
        entries, total = {}, 0
        for member in bundle:
            path = PurePosixPath(member.name)
            if path == PurePosixPath('.') and member.isdir():
                continue
            if path.is_absolute() or '..' in path.parts or not path.parts or path.parts[0] not in TOP_LEVEL:
                raise ValueError('发布归档路径非法')
            name = path.as_posix()
            if name in entries or len(entries) >= 150000:
                raise ValueError('发布归档路径重复或文件过多')
            if len(name) > 4096 or len(member.linkname) > 4096:
                raise ValueError('发布归档路径过长')
            if not (member.isdir() or member.isfile() or member.issym() or member.islnk()):
                raise ValueError('发布归档包含不支持的文件类型')
            total += member.size
            if member.size < 0 or total > MAX_EXPANDED:
                raise ValueError('发布归档展开体积异常')
            entries[name] = member
        for name, member in entries.items():
            for parent in PurePosixPath(name).parents:
                entry = entries.get(parent.as_posix())
                if entry and not entry.isdir():
                    raise ValueError('发布文件不能位于链接或普通文件下面')
            if member.issym():
                if name == 'cms/.next/cache' and member.linkname == '/var/cache/01player-cms':
                    continue
                target = PurePosixPath(member.linkname)
                if target.is_absolute():
                    raise ValueError('发布链接不能指向系统路径')
                parts = list(PurePosixPath(name).parent.parts)
                for part in target.parts:
                    if part == '..':
                        if not parts:
                            raise ValueError('发布链接越界')
                        parts.pop()
                    elif part != '.':
                        parts.append(part)
                # Prevent chains from reaching the one intentionally external cache link.
                resolved = PurePosixPath(*parts)
                if resolved == PurePosixPath('cms/.next/cache') or PurePosixPath('cms/.next/cache') in resolved.parents:
                    raise ValueError('不允许通过缓存链接访问系统目录')
                if name == 'public' and member.linkname != 'dist':
                    raise ValueError('public 必须指向同版本 dist')
            if member.islnk():
                target = PurePosixPath(member.linkname)
                linked = entries.get(target.as_posix())
                if target.is_absolute() or '..' in target.parts or not linked or not linked.isfile():
                    raise ValueError('硬链接必须指向制品内的普通文件')
                total += linked.size
                if total > MAX_EXPANDED:
                    raise ValueError('硬链接展开体积异常')
        # Write files before links, so archive ordering cannot redirect extraction.
        for name, member in entries.items():
            target = destination / name
            if member.isdir():
                target.mkdir(parents=True, exist_ok=True)
                target.chmod(0o755)
            elif member.isfile():
                target.parent.mkdir(parents=True, exist_ok=True)
                with bundle.extractfile(member) as source, target.open('xb') as output:
                    shutil.copyfileobj(source, output, 1024 * 1024)
                target.chmod(0o755 if member.mode & 0o111 else 0o644)
        for name, member in entries.items():
            if member.islnk():
                target = destination / name
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(destination / PurePosixPath(member.linkname).as_posix(), target)
                target.chmod(0o755 if member.mode & 0o111 else 0o644)
        for name, member in entries.items():
            if member.issym():
                target = destination / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.symlink_to(member.linkname)
    for name in ['package.json', 'server/start.mjs', 'cms/.nvmrc', 'cms/package.json',
                 'cms/.next/BUILD_ID', 'cms/node_modules/next/dist/bin/next',
                 'cms/node_modules/payload/bin.js', 'static-release.tgz']:
        target = destination / name
        if not target.is_file() or target.is_symlink() or not target.stat().st_size:
            raise ValueError('完整制品缺少必要文件：' + name)
