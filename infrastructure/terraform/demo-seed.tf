variable "demo_seed_image_tag" {
  description = "Tag for both API images that contain the demo seed command. Leave empty to omit demo jobs."
  type        = string
  default     = ""
}

variable "demo_staff_clerk_user_id" {
  description = "Clerk user ID of the designated demo staff account."
  type        = string
  default     = ""
}

resource "azurerm_container_app_job" "demo_seed" {
  for_each = var.demo_seed_image_tag != "" ? local.api_connection_keys : {}

  name                         = "${each.key}-demo-seed"
  resource_group_name          = azurerm_resource_group.staging.name
  location                     = azurerm_resource_group.staging.location
  container_app_environment_id = azurerm_container_app_environment.staging.id
  workload_profile_name        = "Consumption"
  replica_timeout_in_seconds   = 120
  replica_retry_limit          = 0
  tags                         = local.tags

  manual_trigger_config {
    parallelism              = 1
    replica_completion_count = 1
  }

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

  template {
    container {
      name   = each.key
      image  = "${azurerm_container_registry.staging.login_server}/${each.key}:${var.demo_seed_image_tag}"
      args   = ["--seed-demo"]
      cpu    = 0.25
      memory = "0.5Gi"

      env {
        name        = each.value
        secret_name = "database-connection"
      }

      env {
        name  = "Clerk__Authority"
        value = var.clerk_authority
      }

      env {
        name  = "DemoSeed__StaffClerkUserId"
        value = var.demo_staff_clerk_user_id
      }
    }
  }

  lifecycle {
    precondition {
      condition     = var.deploy_apis && trimspace(var.demo_staff_clerk_user_id) != ""
      error_message = "Demo jobs require the API deployment settings and a designated Clerk test user ID."
    }
  }

  depends_on = [azurerm_role_assignment.registry_pull, azurerm_role_assignment.database_secrets]
}
