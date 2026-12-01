#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077

test -n "${CLUB_DEPLOY_SSH_KEY_B64:-}"
test -f deploy/known_hosts
commit=$(git rev-parse HEAD)
[[ "$commit" =~ ^[a-f0-9]{40}$ ]] || exit 1
archive="$PWD/artifacts/full-release-$commit/01player-runtime-$commit.tgz"
test -s "$archive"
(cd "$(dirname -- "$archive")" && sha256sum --check "$(basename -- "$archive").sha256")
digest=$(sha256sum "$archive" | cut -d ' ' -f 1)

ci_ssh_dir=$(mktemp -d "${TMPDIR:-/tmp}/01aiclub-flow-ssh.XXXXXXXX")
cleanup() {
  result=$?
  if [[ -d "$ci_ssh_dir" && "${ci_ssh_dir##*/}" == 01aiclub-flow-ssh.* ]]; then rm -rf -- "$ci_ssh_dir"; fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 129' HUP
trap 'exit 130' INT

if printf '' | base64 --decode > /dev/null 2>&1; then
  printf '%s' "$CLUB_DEPLOY_SSH_KEY_B64" | base64 --decode > "$ci_ssh_dir/key"
else
  printf '%s' "$CLUB_DEPLOY_SSH_KEY_B64" | base64 -D > "$ci_ssh_dir/key"
fi
unset CLUB_DEPLOY_SSH_KEY_B64
chmod 600 "$ci_ssh_dir/key"
ssh-keygen -yf "$ci_ssh_dir/key" > /dev/null
printf '零一玩家完整制品 SHA-256：%s\n' "$digest"
set +e
ssh -T -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes \
  -o UserKnownHostsFile=deploy/known_hosts -o ConnectTimeout=15 \
  -o ServerAliveInterval=15 -o ServerAliveCountMax=4 \
  -i "$ci_ssh_dir/key" 01aiclub-deploy@47.106.14.254 "publish-full $commit $digest" < "$archive"
result=$?
set -e
if [[ "$result" == 75 ]]; then
  echo '该提交已被更新的 main 替代，后续流水线接续发布。'
  exit 0
fi
exit "$result"
