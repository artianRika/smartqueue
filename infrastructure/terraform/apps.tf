data "azurerm_client_config" "current" {}

locals {
  api_connection_keys = {
    profile-api = "ConnectionStrings__ProfileDb"
    queue-api   = "ConnectionStrings__QueueDb"
  }
}

resource "azurerm_key_vault" "staging" {
  name                       = "kv-sq-stg-${var.name_suffix}"
  location                   = azurerm_resource_group.staging.location
  resource_group_name        = azurerm_resource_group.staging.name
  tenant_id                  = data.azurerm_client_config.current.tenant_id
  sku_name                   = "standard"
  rbac_authorization_enabled = true
  tags                       = local.tags
}

resource "azurerm_user_assigned_identity" "apis" {
  name                = "id-api-${local.name}"
  location            = azurerm_resource_group.staging.location
  resource_group_name = azurerm_resource_group.staging.name
  tags                = local.tags
}

resource "azurerm_role_assignment" "registry_pull" {
  scope                = azurerm_container_registry.staging.id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_user_assigned_identity.apis.principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "database_secrets" {
  scope                = azurerm_key_vault.staging.id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_user_assigned_identity.apis.principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_container_app" "api" {
  for_each = var.deploy_apis ? local.api_connection_keys : {}

  name                         = each.key
  resource_group_name          = azurerm_resource_group.staging.name
  container_app_environment_id = azurerm_container_app_environment.staging.id
  revision_mode                = "Single"
  workload_profile_name        = "Consumption"
  tags                         = local.tags

  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.apis.id]
  }

  registry {
    server   = azurerm_container_registry.staging.login_server
    identity = azurerm_user_assigned_identity.apis.id
  }

  secret {
    name                = "database-connection"
    identity            = azurerm_user_assigned_identity.apis.id
    key_vault_secret_id = "${azurerm_key_vault.staging.vault_uri}secrets/${each.key}-database"
  }

  ingress {
    external_enabled = true
    target_port      = 8080

    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }

  template {
    min_replicas = 1
    max_replicas = 1

    container {
      name   = each.key
      image  = "${azurerm_container_registry.staging.login_server}/${each.key}:${var.api_image_tag}"
      cpu    = 0.5
      memory = "1Gi"

      env {
        name        = each.value
        secret_name = "database-connection"
      }

      env {
        name  = "Clerk__Authority"
        value = var.clerk_authority
      }

      readiness_probe {
        transport = "HTTP"
        port      = 8080
        path      = "/health"
      }
    }
  }

  lifecycle {
    ignore_changes = [secret]
    precondition {
      condition     = var.api_image_tag != "" && startswith(var.clerk_authority, "https://")
      error_message = "Set an API image tag and an HTTPS Clerk authority before deploying the APIs."
    }
  }

  depends_on = [azurerm_role_assignment.registry_pull, azurerm_role_assignment.database_secrets]
}
