#!/bin/bash
set -euo pipefail
[[ $(id -un) == 01aiclub-deploy ]] || exit 1
exec sudo -n -- /usr/local/lib/01player-release/operations/release.py "${SSH_ORIGINAL_COMMAND:-}"
