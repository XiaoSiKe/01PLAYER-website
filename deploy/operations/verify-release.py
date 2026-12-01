#!/usr/bin/env python3
"""Use the production parser on a finished archive in independent CI."""
import importlib.util
from pathlib import Path
import sys
import tempfile

path = Path(__file__).with_name('release.py')
spec = importlib.util.spec_from_file_location('full_release', path)
release = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = release
spec.loader.exec_module(release)
if len(sys.argv) != 3:
    raise SystemExit('用法：verify-release.py 完整归档 提交号')
with tempfile.TemporaryDirectory(prefix='01player-release-verify-') as directory:
    release.verify_candidate(Path(sys.argv[1]), Path(directory), sys.argv[2])
print('完整制品、静态清单、提交号及链接校验通过。')
