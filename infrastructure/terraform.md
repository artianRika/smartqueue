# SmartQueue Azure MVP

Terraform creates a resource group, Basic Azure Container Registry, Log
Analytics workspace, Container Apps environment, and private PostgreSQL 17
server with one `smartqueue` database. The default region is
West Europe. Choose a different region if your subscription requires it.

## Preview the changes

With the Azure CLI and Terraform 1.11 or later installed, run from the repository root.

```bash
az login
az account set --subscription '<subscription-id>'
az provider register --namespace Microsoft.App --wait
export TF_VAR_subscription_id='<subscription-id>'
export TF_VAR_location='<allowed-region-code>'
export TF_VAR_name_suffix='<unique-suffix>'
read -rs -p 'Staging PostgreSQL admin password: ' TF_VAR_postgresql_admin_password
export TF_VAR_postgresql_admin_password
terraform -chdir=infrastructure/terraform init
terraform -chdir=infrastructure/terraform validate
terraform -chdir=infrastructure/terraform plan
```

Replace the placeholders before running the commands. For Azure for Students,
choose a region allowed by your subscription that offers Container Apps
Consumption and PostgreSQL Flexible Server B1ms. Poland Central
(`polandcentral`) worked for SmartQueue's PostgreSQL B1ms deployment. Choose 4 to 10
lowercase letters or digits for the suffix so the registry name is globally unique.
Review the subscription, region, planned resources, and Azure charges before
applying the plan. Keep local state out of Git and configure shared state before
multiple people or CI manage this deployment.

After a failed apply, wait for Azure operations to finish before generating a
fresh plan. If Key Vault creation failed during polling, check whether Azure
created the vault and import it if it exists outside Terraform state. If
PostgreSQL reports a missing delegated subnet, confirm the subnet has reached
`Succeeded` before retrying. When starting over after deleting the resource
group, use a fresh suffix to avoid reusing a soft-deleted vault name.

Terraform passes the PostgreSQL admin password through a write-only field.
Use a unique password from your password manager and keep it available for
apply. Increment the write-only password version when rotating it.

The database uses a Burstable B1ms instance with 32 GiB of storage and has public
network access disabled. The Container Apps environment and database use separate
subnets in the same virtual network. If you already applied the earlier
foundation, review the plan carefully because adding a subnet replaces the
Container Apps environment.

## Deploy the APIs

Apply the foundation with `deploy_apis = false` first. It also creates Key
Vault and a managed identity that can pull registry images and read vault secrets.

1. Build the two API images using the `backend` directory as the Docker build
   context. Push them to the registry as `profile-api` and `queue-api` with
   the same release tag.
2. In Key Vault, add `profile-api-database` and `queue-api-database` as
   PostgreSQL connection strings. Use the private PostgreSQL hostname, database
   `smartqueue`, and `SSL Mode=VerifyFull`. The API logins need permission to
   run their startup migrations. QueueApi also needs read access to the profile
   schema. The account adding secrets needs the Key Vault Secrets Officer role
   on the staging vault.
3. Set `TF_VAR_deploy_apis=true`, `TF_VAR_api_image_tag` to the pushed tag, and
   `TF_VAR_clerk_authority` to the staging Clerk issuer. Review the plan before
   applying. The apps expose HTTPS endpoints publicly, so use synthetic data.
4. Read the API URLs with `terraform -chdir=infrastructure/terraform output
   api_urls` and check `/health` and `/api/queues` on QueueApi. Check
   `/health` on ProfileApi.

Before messaging is enabled, each API scales between zero and one replica
with 0.5 vCPU and 1 GiB RAM per replica. The first request after inactivity
may take longer while the app starts.
Keep the replica limit at one while each API applies migrations on startup.
ProfileApi must finish migrating before QueueApi can serve requests that read
profile data.

## Provision messaging

Set `deploy_service_bus = true` to add the Standard Service Bus namespace,
the `ticket-events` topic, and the `notification-worker` subscription.
Keep the existing API inputs enabled and use the same Terraform state so the
next plan retains the deployed APIs. Standard has an hourly base charge, so
review the plan and pricing before applying.

Push updated `queue-api` and `notification-worker` images under the same new
tag, then set `deploy_messaging_apps = true` and `messaging_image_tag` to that
tag. Keep `api_image_tag` at the deployed ProfileApi tag. Review a fresh plan
before applying.

Terraform grants QueueApi send access to the topic and NotificationWorker
receive access to its subscription through separate managed identities.
NotificationWorker runs without ingress and uses the existing
`queue-api-database` Key Vault secret. Both messaging services keep one
replica running so the outbox and subscription can drain without HTTP traffic.
