#!/usr/bin/env bash
set -euo pipefail

dry_run=0
if [[ "${1:-}" == "--dry-run" ]]; then
  if [[ $# -ne 1 ]]; then
    printf '%s\n' "usage: gcp-deploy-setup.sh [--dry-run]" >&2
    exit 1
  fi
  dry_run=1
elif [[ $# -gt 0 ]]; then
  printf '%s\n' "usage: gcp-deploy-setup.sh [--dry-run]" >&2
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

missing() {
  ! run read "$@" >/dev/null 2>&1
}

PROJECT_ID="${PROJECT_ID:-$(run read config get-value project)}"
ZONE="${ZONE:-us-central1-a}"
INSTANCE="${INSTANCE:-guadalupe-reyes-bot}"
GITHUB_REPO="${GITHUB_REPO:-givanse/guadalupe-reyes-bot}"
SERVICE_ACCOUNT_NAME="${SERVICE_ACCOUNT_NAME:-github-deployer}"
POOL_ID="${POOL_ID:-github}"
PROVIDER_ID="${PROVIDER_ID:-github}"

if [[ -z "${PROJECT_ID}" || "${PROJECT_ID}" == "(unset)" ]]; then
  die "Set PROJECT_ID or select a gcloud project."
fi

project_number="$(run read projects describe "${PROJECT_ID}" --format='value(projectNumber)')"
if [[ -z "${project_number}" ]]; then
  die "Could not read the project number for ${PROJECT_ID}."
fi

runtime_sa="$(run read compute instances describe "${INSTANCE}" \
  --zone "${ZONE}" \
  --project "${PROJECT_ID}" \
  --format='value(serviceAccounts[0].email)')"
if [[ -z "${runtime_sa}" ]]; then
  die "Could not read the service account on ${INSTANCE}."
fi

sa_email="${SERVICE_ACCOUNT_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

run write services enable \
  iam.googleapis.com \
  iamcredentials.googleapis.com \
  sts.googleapis.com \
  iap.googleapis.com \
  oslogin.googleapis.com \
  compute.googleapis.com \
  cloudresourcemanager.googleapis.com \
  --project "${PROJECT_ID}" \
  --quiet

if missing iam service-accounts describe "${sa_email}" --project "${PROJECT_ID}"; then
  run write iam service-accounts create "${SERVICE_ACCOUNT_NAME}" \
    --project "${PROJECT_ID}" \
    --quiet
fi

bind_project() {
  run write projects add-iam-policy-binding "${PROJECT_ID}" \
    --member "serviceAccount:${sa_email}" \
    --role "$1" \
    --condition=None \
    --quiet
}

bind_project roles/compute.viewer
bind_project roles/iap.tunnelResourceAccessor
bind_project roles/compute.osAdminLogin

run write iam service-accounts add-iam-policy-binding "${runtime_sa}" \
  --project "${PROJECT_ID}" \
  --member "serviceAccount:${sa_email}" \
  --role roles/iam.serviceAccountUser \
  --condition=None \
  --quiet

oslogin="$(run read compute instances describe "${INSTANCE}" \
  --zone "${ZONE}" \
  --project "${PROJECT_ID}" \
  --format 'value(metadata.items.filter("key:enable-oslogin").firstof(value))')"
if [[ "${oslogin}" != "TRUE" ]]; then
  run write compute instances add-metadata "${INSTANCE}" \
    --zone "${ZONE}" \
    --project "${PROJECT_ID}" \
    --metadata enable-oslogin=TRUE \
    --quiet
fi

if missing iam workload-identity-pools describe "${POOL_ID}" \
  --location=global \
  --project "${PROJECT_ID}"; then
  run write iam workload-identity-pools create "${POOL_ID}" \
    --location=global \
    --project "${PROJECT_ID}" \
    --quiet
fi

if missing iam workload-identity-pools providers describe "${PROVIDER_ID}" \
  --workload-identity-pool "${POOL_ID}" \
  --location=global \
  --project "${PROJECT_ID}"; then
  run write iam workload-identity-pools providers create-oidc "${PROVIDER_ID}" \
    --workload-identity-pool "${POOL_ID}" \
    --location=global \
    --project "${PROJECT_ID}" \
    --issuer-uri "https://token.actions.githubusercontent.com" \
    --attribute-mapping "google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
    --attribute-condition "assertion.repository=='${GITHUB_REPO}' && assertion.ref=='refs/heads/main'" \
    --quiet
fi

run write iam service-accounts add-iam-policy-binding "${sa_email}" \
  --project "${PROJECT_ID}" \
  --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/${project_number}/locations/global/workloadIdentityPools/${POOL_ID}/attribute.repository/${GITHUB_REPO}" \
  --condition=None \
  --quiet

provider="projects/${project_number}/locations/global/workloadIdentityPools/${POOL_ID}/providers/${PROVIDER_ID}"
printf '\n'
printf 'gh variable set GCP_PROJECT_ID --repo %q --body %q\n' "${GITHUB_REPO}" "${PROJECT_ID}"
printf 'gh variable set GCP_WORKLOAD_IDENTITY_PROVIDER --repo %q --body %q\n' "${GITHUB_REPO}" "${provider}"
printf 'gh variable set GCP_SERVICE_ACCOUNT --repo %q --body %q\n' "${GITHUB_REPO}" "${sa_email}"
