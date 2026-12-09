#!/usr/bin/env bash
set -euo pipefail

sync_secrets() (
  : "${AZURE_KEY_VAULT_NAME:?Set AZURE_KEY_VAULT_NAME on the azure-setup environment}"
  : "${PROFILE_API_DATABASE:?Set PROFILE_API_DATABASE on the azure-setup environment}"
  : "${QUEUE_API_DATABASE:?Set QUEUE_API_DATABASE on the azure-setup environment}"
  : "${CLERK_SECRET_KEY:?Set CLERK_SECRET_KEY on the azure-setup environment}"

  local secret_file
  secret_file=$(mktemp)
  trap 'rm -f -- "$secret_file"' EXIT

  write_secret() {
    printf '%s' "$2" > "$secret_file"
    az keyvault secret set --vault-name "$AZURE_KEY_VAULT_NAME" --name "$1" \
      --file "$secret_file" --encoding utf-8 --output none --only-show-errors
    echo "Updated Key Vault secret $1."
  }

  write_secret profile-api-database "$PROFILE_API_DATABASE"
  write_secret queue-api-database "$QUEUE_API_DATABASE"
  write_secret clerk-bootstrap-secret-key "$CLERK_SECRET_KEY"
)

wait_for_api() {
  local app=$1 fqdn attempt
  fqdn=$(az containerapp show --resource-group "$AZURE_RESOURCE_GROUP" --name "$app" \
    --query properties.configuration.ingress.fqdn --output tsv --only-show-errors)
  if [[ -z "$fqdn" || "$fqdn" == "None" ]]; then
    echo "Could not find the HTTPS endpoint for $app." >&2
    return 1
  fi

  for attempt in {1..15}; do
    if curl --fail --silent --max-time 15 "https://$fqdn/health" >/dev/null; then
      return 0
    fi
    sleep 5
  done

  echo "$app did not become healthy. Check the revision and its migration logs." >&2
  return 1
}

run_job() {
  local job=$1 execution status attempt
  execution=$(az containerapp job start --resource-group "$AZURE_RESOURCE_GROUP" --name "$job" \
    --query name --output tsv --only-show-errors)
  if [[ -z "$execution" || "$execution" == "None" ]]; then
    echo "Azure did not return an execution name for $job." >&2
    return 1
  fi
  echo "Started $job ($execution)."

  for attempt in {1..40}; do
    if status=$(az containerapp job execution show --resource-group "$AZURE_RESOURCE_GROUP" --name "$job" \
      --job-execution-name "$execution" --query properties.status --output tsv --only-show-errors); then
      case "$status" in
        Succeeded)
          echo "$job succeeded ($execution)."
          return 0
          ;;
        Failed|Stopped|Degraded|Canceled|Cancelled)
          echo "$job ended with status $status ($execution)." >&2
          return 1
          ;;
      esac
    fi
    sleep 5
  done

  echo "Timed out waiting for $job ($execution). Check this execution in Azure before retrying." >&2
  return 1
}

operation=${1:-}
case "$operation" in
  sync-secrets)
    sync_secrets
    exit 0
    ;;
  bootstrap-superadmin) jobs=(profile-api-bootstrap-superadmin) ;;
  seed-demo) jobs=(profile-api-demo-seed queue-api-demo-seed) ;;
  bootstrap-and-seed) jobs=(profile-api-bootstrap-superadmin profile-api-demo-seed queue-api-demo-seed) ;;
  *) echo "Choose sync-secrets, bootstrap-superadmin, seed-demo, or bootstrap-and-seed." >&2; exit 2 ;;
esac

: "${AZURE_RESOURCE_GROUP:?Set AZURE_RESOURCE_GROUP on the azure-setup environment}"
for job in "${jobs[@]}"; do
  az containerapp job show --resource-group "$AZURE_RESOURCE_GROUP" --name "$job" \
    --output none --only-show-errors
done

wait_for_api profile-api
if [[ "$operation" != bootstrap-superadmin ]]; then
  wait_for_api queue-api
fi

for job in "${jobs[@]}"; do
  run_job "$job"
done
