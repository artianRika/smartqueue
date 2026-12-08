variable "deploy_service_bus" {
  description = "Provision the Standard Service Bus namespace for ticket events."
  type        = bool
  default     = false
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
