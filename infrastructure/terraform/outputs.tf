output "resource_group_name" {
  value = azurerm_resource_group.staging.name
}

output "registry_login_server" {
  value = azurerm_container_registry.staging.login_server
}

output "container_app_environment_id" {
  value = azurerm_container_app_environment.staging.id
}
