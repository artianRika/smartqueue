# Azure staging foundation

Terraform creates a resource group, Basic Azure Container Registry, Log
Analytics workspace, and Container Apps environment. The default region is
West Europe. Choose a different region if your subscription requires it.

## Preview the changes

With the Azure CLI and Terraform installed, run from the repository root.

```bash
az login
az account set --subscription '<subscription-id>'
export TF_VAR_subscription_id='<subscription-id>'
export TF_VAR_name_suffix='<unique-suffix>'
terraform -chdir=infrastructure/terraform init
terraform -chdir=infrastructure/terraform validate
terraform -chdir=infrastructure/terraform plan
```

Replace the placeholders before running the commands. The suffix must be 4 to
10 lowercase letters or digits and make the registry name globally unique.
Review the subscription, region, planned resources, and Azure charges before
applying the plan. Keep local state out of Git and configure shared state before
multiple people or CI manage this deployment.

The next step adds PostgreSQL and deploys ProfileApi and QueueApi as separate
Container Apps. The foundation itself creates no API endpoints.
