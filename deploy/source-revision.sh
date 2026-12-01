#!/usr/bin/env bash
# Capture trusted source identity before generators update derived files.
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
revision=$(git rev-parse --verify HEAD)
[[ "$revision" =~ ^[a-f0-9]{40}$ ]] || { echo '源码提交号无效。' >&2; exit 1; }
if [[ -n "$(git status --porcelain)" ]]; then
    echo '正式构建需要干净的已提交源码。' >&2
    git status --short >&2
    exit 1
fi
printf '%s\n' "$revision"
