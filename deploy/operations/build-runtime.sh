#!/usr/bin/env bash
# Build only on a separate Linux x64 machine; production receives the finished archive.
set -euo pipefail
umask 022

if [[ -d /etc/01player-runtime || -d /etc/01PLAYER ]]; then
    echo '禁止在生产主机构建；请使用 GitHub Actions 或独立 Linux 构建机。' >&2
    exit 1
fi
[[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]] || {
    echo '运行时制品需在独立 Linux x64 构建机生成。' >&2
    exit 1
}
[[ $# == 1 && "$1" == /* && ! -e "$1" && ! -L "$1" ]] || {
    echo '用法：build-runtime.sh 不存在的绝对输出目录' >&2
    exit 2
}
output=$1
source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)
cd "$source_dir"
commit=$(bash deploy/source-revision.sh)
[[ "$(node -v)" == "v$(cat cms/.nvmrc)" ]] || { echo 'Node 版本需与 cms/.nvmrc 一致。' >&2; exit 1; }
export BUILD_VCS_NUMBER=$commit

build_dir=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/01player-runtime-build.XXXXXXXX")
trap 'rm -rf -- "$build_dir"' EXIT
npm ci --no-audit --no-fund
npm ci --prefix cms --no-audit --no-fund
npm run build

# Build and migrate disposable data. The archive never includes this directory or its credentials.
export NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
export CLUB_CMS_DATA="$build_dir/data" CMS_OWNER_EMAIL=build@example.test
export PAYLOAD_SECRET="$(node -e 'console.log(require("node:crypto").randomBytes(48).toString("hex"))')"
export COMMUNITY_STAFF_BRIDGE_SECRET="$(node -e 'console.log(require("node:crypto").randomBytes(48).toString("hex"))')"
export CMS_OWNER_PASSWORD="$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))')"
npm --prefix cms run migrate
npm --prefix cms run build
bash deploy/operations/stage-runtime.sh "$source_dir" "$build_dir/runtime"
# Ship static files once. The trusted receiver verifies and expands this CI-built archive.
tar -czf "$build_dir/runtime/static-release.tgz" -C "$build_dir/runtime/dist" .
rm -rf -- "$build_dir/runtime/dist"

archive="01player-runtime-$commit.tgz"
tar -czf "$build_dir/$archive" -C "$build_dir/runtime" .
(cd "$build_dir" && sha256sum "$archive" > "$archive.sha256")
mkdir -p -- "$output"
mv -- "$build_dir/$archive" "$build_dir/$archive.sha256" "$output/"
printf '运行时制品与 SHA-256 已生成：%s\n' "$output/$archive"
