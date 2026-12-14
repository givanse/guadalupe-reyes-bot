#!/usr/bin/env bash
set -euo pipefail

usage="usage: NOTIFICATION_CHANNEL=projects/P/notificationChannels/ID gcp-alerts-setup.sh [--dry-run]"

dry_run=0
if [[ "${1:-}" == "--dry-run" ]]; then
  if [[ $# -ne 1 ]]; then
    printf '%s\n' "${usage}" >&2
    exit 1
  fi
  dry_run=1
elif [[ $# -gt 0 ]]; then
  printf '%s\n' "${usage}" >&2
  exit 1
fi

die() {
  printf '%s\n' "$1" >&2
  exit 1
}

run() {
  local mode="$1"
  shift
  if [[ "${mode}" == "write" && "${dry_run}" -eq 1 ]]; then
    printf 'gcloud'
    local arg
    for arg in "$@"; do
      printf ' %q' "${arg}"
    done
    printf '\n'
    return 0
  fi
  gcloud "$@"
}

PROJECT_ID="${PROJECT_ID:-$(run read config get-value project)}"
NOTIFICATION_CHANNEL="${NOTIFICATION_CHANNEL:-}"
METRIC_NAME="${METRIC_NAME:-whatsapp_session_alerts}"
POLICY_NAME="${POLICY_NAME:-guadalupe-reyes-bot lost WhatsApp session}"

if [[ -z "${PROJECT_ID}" || "${PROJECT_ID}" == "(unset)" ]]; then
  die "Set PROJECT_ID or select a gcloud project."
fi
if [[ -z "${NOTIFICATION_CHANNEL}" ]]; then
  die "Set NOTIFICATION_CHANNEL to an existing channel. List them with: gcloud beta monitoring channels list --project ${PROJECT_ID}"
fi

# The bot logs one JSON line per event. The Docker gcplogs driver stores that
# line in jsonPayload.message, so the filter matches the "alert" field text.
log_filter='resource.type="gce_instance"
logName="projects/'"${PROJECT_ID}"'/logs/gcplogs-docker-driver"
(jsonPayload.message:"\"alert\":\"session_" OR jsonPayload.message:"\"alert\":\"connection_down\"")'

run write services enable monitoring.googleapis.com logging.googleapis.com \
  --project "${PROJECT_ID}" \
  --quiet

if ! run read logging metrics describe "${METRIC_NAME}" \
  --project "${PROJECT_ID}" >/dev/null 2>&1; then
  run write logging metrics create "${METRIC_NAME}" \
    --project "${PROJECT_ID}" \
    --description "Bot logged a lost or stalled WhatsApp session" \
    --log-filter "${log_filter}"
fi

policy="$(run read monitoring policies list \
  --project "${PROJECT_ID}" \
  --filter "displayName=\"${POLICY_NAME}\"" \
  --format 'value(name)' 2>/dev/null || true)"
if [[ -z "${policy}" ]]; then
  policy_file="$(mktemp)"
  trap 'rm -f "${policy_file}"' EXIT
  cat >"${policy_file}" <<EOF
{
  "displayName": "${POLICY_NAME}",
  "combiner": "OR",
  "conditions": [
    {
      "displayName": "Bot logged a lost WhatsApp session",
      "conditionThreshold": {
        "filter": "metric.type=\"logging.googleapis.com/user/${METRIC_NAME}\" AND resource.type=\"gce_instance\"",
        "comparison": "COMPARISON_GT",
        "thresholdValue": 0,
        "duration": "0s",
        "aggregations": [
          {
            "alignmentPeriod": "60s",
            "perSeriesAligner": "ALIGN_DELTA"
          }
        ],
        "trigger": { "count": 1 }
      }
    }
  ],
  "alertStrategy": { "autoClose": "1800s" },
  "notificationChannels": ["${NOTIFICATION_CHANNEL}"]
}
EOF
  if [[ "${dry_run}" -eq 1 ]]; then
    cat "${policy_file}"
  fi
  run write monitoring policies create \
    --project "${PROJECT_ID}" \
    --policy-from-file "${policy_file}" \
    --quiet
fi
