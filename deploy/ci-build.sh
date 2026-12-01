#!/usr/bin/env bash
set -euo pipefail

# 构建阶段不持有发布密钥。
unset CLUB_DEPLOY_SSH_KEY_B64
test "$(cat cms/.nvmrc)" = '24.22.3'
BUILD_VCS_NUMBER=$(bash deploy/source-revision.sh)
export BUILD_VCS_NUMBER

node_runtime=$(mktemp -d)
archive="$node_runtime/node-v24.22.3-linux-x64.tar.gz"
cleanup() { rm -rf -- "$node_runtime"; }
trap cleanup EXIT

curl -fsSL --retry 3 --max-time 180 \
  https://nodejs.org/dist/v24.22.3/node-v24.22.3-linux-x64.tar.gz -o "$archive"
printf '%s  %s\n' 061ec3e3062115705b56b51fa9cc330ab50d34b6969387d4e4b1a50c6809acc2 "$archive" | sha256sum --check -
tar -xzf "$archive" -C "$node_runtime"
export PATH="$node_runtime/node-v24.22.3-linux-x64/bin:$PATH"
test "$(node --version)" = 'v24.22.3'

bash deploy/operations/build-runtime.sh "$PWD/artifacts/full-release-$BUILD_VCS_NUMBER"
