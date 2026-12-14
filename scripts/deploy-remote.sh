#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 || -z "$1" ]]; then
  printf '%s\n' "usage: deploy-remote.sh <ghcr-username>" >&2
  exit 1
fi

token=""
IFS= read -r token || true
if [[ -z "${token}" ]]; then
  printf '%s\n' "GHCR token missing on stdin. Pipe the token into this script." >&2
  exit 1
fi

cd /opt/guadalupe-reyes-bot
install -m 0644 /tmp/deploy/docker-compose.yml /opt/guadalupe-reyes-bot/docker-compose.yml
install -m 0644 /tmp/deploy/docker-compose.gcp.yml /opt/guadalupe-reyes-bot/docker-compose.override.yml
install -d -m 0755 /opt/guadalupe-reyes-bot/scripts
install -m 0755 /tmp/deploy/backup.sh /opt/guadalupe-reyes-bot/scripts/backup.sh

if [[ ! -f /opt/guadalupe-reyes-bot/.env ]]; then
  printf '%s\n' "missing /opt/guadalupe-reyes-bot/.env. Create it from .env.example before deploying." >&2
  exit 1
fi

ghcr_logout() {
  docker logout ghcr.io || true
}
trap ghcr_logout EXIT

printf '%s' "${token}" | docker login ghcr.io -u "$1" --password-stdin
unset token

docker compose pull
docker compose up -d --no-build --remove-orphans

ghcr_logout
trap - EXIT

docker image prune -f

fail() {
  printf '%s\n' "$1" >&2
  docker compose logs --tail=50 bot >&2 || true
  exit 1
}

bot_state() {
  local id
  id="$(docker compose ps -aq --status running bot)"
  if [[ -z "${id}" ]]; then
    id="$(docker compose ps -aq bot)"
  fi
  id="${id%%$'\n'*}"
  if [[ -z "${id}" ]]; then
    return 0
  fi
  docker inspect -f '{{.Id}} {{.State.Status}} {{.RestartCount}}' "${id}"
}

baseline_id=""
baseline_restarts=""
running=0
deadline=$((SECONDS + 30))
while [[ "${SECONDS}" -lt "${deadline}" ]]; do
  line="$(bot_state)"
  if [[ -z "${line}" ]]; then
    if [[ -n "${baseline_id}" ]]; then
      fail "bot service restarted during deploy"
    fi
    running=0
    sleep 2
    continue
  fi
  read -r cur_id status restarts <<<"${line}"
  if [[ -z "${baseline_id}" ]]; then
    baseline_id="${cur_id}"
    baseline_restarts="${restarts}"
  fi
  if [[ "${cur_id}" != "${baseline_id}" || "${restarts}" != "${baseline_restarts}" || "${status}" == "restarting" ]]; then
    fail "bot service restarted during deploy"
  fi
  if [[ "${status}" == "running" ]]; then
    running=1
  else
    running=0
  fi
  sleep 2
done
if [[ "${running}" -ne 1 ]]; then
  fail "bot service is not running"
fi
