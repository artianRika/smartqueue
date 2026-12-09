variable "deploy_service_bus" {
  description = "Provision the Standard Service Bus namespace for ticket events."
  type        = bool
  default     = false
}

variable "deploy_messaging_apps" {
  description = "Connect QueueApi to Service Bus and deploy NotificationWorker."
  type        = bool
  default     = false

  validation {
    condition = !var.deploy_messaging_apps || (
      var.deploy_apis && var.deploy_service_bus && trimspace(var.messaging_image_tag) != ""
    )
    error_message = "Messaging apps require deploy_apis, deploy_service_bus, and a messaging_image_tag."
  }
}

variable "messaging_image_tag" {
  description = "Registry tag for the managed-identity QueueApi and NotificationWorker images."
  type        = string
  default     = ""
}

resource "azurerm_servicebus_namespace" "mvp" {
  count = var.deploy_service_bus ? 1 : 0

  name                = "sb-${local.name}"
  location            = azurerm_resource_group.staging.location
  resource_group_name = azurerm_resource_group.staging.name
  sku                 = "Standard"
  local_auth_enabled  = false
  tags                = local.tags
}

resource "azurerm_servicebus_topic" "ticket_events" {
  count = var.deploy_service_bus ? 1 : 0

  name         = "ticket-events"
  namespace_id = azurerm_servicebus_namespace.mvp[0].id
}

resource "azurerm_servicebus_subscription" "notification_worker" {
  count = var.deploy_service_bus ? 1 : 0

  name               = "notification-worker"
  topic_id           = azurerm_servicebus_topic.ticket_events[0].id
  max_delivery_count = 10
}

locals {
  service_bus_hostname = var.deploy_service_bus ? "${azurerm_servicebus_namespace.mvp[0].name}.servicebus.windows.net" : null
}

resource "azurerm_user_assigned_identity" "messaging" {
  for_each = var.deploy_messaging_apps ? toset(["queue-publisher", "notification-worker"]) : toset([])

  name                = "id-${each.key}-${local.name}"
  resource_group_name = azurerm_resource_group.staging.name
  location            = azurerm_resource_group.staging.location
  tags                = local.tags
}

resource "azurerm_role_assignment" "service_bus_sender" {
  count = var.deploy_messaging_apps ? 1 : 0

  scope                = azurerm_servicebus_topic.ticket_events[0].id
  role_definition_name = "Azure Service Bus Data Sender"
  principal_id         = azurerm_user_assigned_identity.messaging["queue-publisher"].principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "service_bus_receiver" {
  count = var.deploy_messaging_apps ? 1 : 0

  scope                = azurerm_servicebus_subscription.notification_worker[0].id
  role_definition_name = "Azure Service Bus Data Receiver"
  principal_id         = azurerm_user_assigned_identity.messaging["notification-worker"].principal_id
  principal_type       = "ServicePrincipal"
}
