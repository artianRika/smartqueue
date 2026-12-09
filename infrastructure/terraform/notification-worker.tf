resource "azurerm_role_assignment" "worker_registry_pull" {
  count = var.deploy_messaging_apps ? 1 : 0

  scope                = azurerm_container_registry.staging.id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_user_assigned_identity.messaging["notification-worker"].principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "worker_database_secret" {
  count = var.deploy_messaging_apps ? 1 : 0

  scope                = "${azurerm_key_vault.staging.id}/secrets/queue-api-database"
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_user_assigned_identity.messaging["notification-worker"].principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_container_app" "notification_worker" {
  count = var.deploy_messaging_apps ? 1 : 0

  name                         = "notification-worker"
  resource_group_name          = azurerm_resource_group.staging.name
  container_app_environment_id = azurerm_container_app_environment.staging.id
  revision_mode                = "Single"
  workload_profile_name        = "Consumption"
  tags                         = local.tags

  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.messaging["notification-worker"].id]
  }

  registry {
    server   = azurerm_container_registry.staging.login_server
    identity = azurerm_user_assigned_identity.messaging["notification-worker"].id
  }

  secret {
    name                = "database-connection"
    identity            = azurerm_user_assigned_identity.messaging["notification-worker"].id
    key_vault_secret_id = "${azurerm_key_vault.staging.vault_uri}secrets/queue-api-database"
  }

  template {
    min_replicas = 1
    max_replicas = 1

    container {
      name   = "notification-worker"
      image  = "${azurerm_container_registry.staging.login_server}/notification-worker:${var.messaging_image_tag}"
      cpu    = 0.25
      memory = "0.5Gi"

      env {
        name        = "ConnectionStrings__QueueDb"
        secret_name = "database-connection"
      }

      dynamic "env" {
        for_each = {
          ServiceBus__FullyQualifiedNamespace = local.service_bus_hostname
          ServiceBus__ManagedIdentityClientId = azurerm_user_assigned_identity.messaging["notification-worker"].client_id
          ServiceBus__TopicName               = azurerm_servicebus_topic.ticket_events[0].name
          ServiceBus__SubscriptionName        = azurerm_servicebus_subscription.notification_worker[0].name
        }
        content {
          name  = env.key
          value = env.value
        }
      }
    }
  }

  lifecycle {
    ignore_changes = [secret, template[0].container[0].image]
  }

  depends_on = [
    azurerm_role_assignment.worker_registry_pull,
    azurerm_role_assignment.worker_database_secret,
    azurerm_role_assignment.service_bus_receiver,
  ]
}
