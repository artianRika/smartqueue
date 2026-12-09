resource "azurerm_virtual_network" "staging" {
  name                = "vnet-${local.name}"
  resource_group_name = azurerm_resource_group.staging.name
  location            = azurerm_resource_group.staging.location
  address_space       = ["10.40.0.0/16"]
  tags                = local.tags
}

resource "azurerm_subnet" "container_apps" {
  name                 = "container-apps"
  resource_group_name  = azurerm_resource_group.staging.name
  virtual_network_name = azurerm_virtual_network.staging.name
  address_prefixes     = ["10.40.0.0/24"]

  delegation {
    name = "container-apps"
    service_delegation {
      name    = "Microsoft.App/environments"
      actions = ["Microsoft.Network/virtualNetworks/subnets/join/action"]
    }
  }
}

resource "azurerm_subnet" "postgresql" {
  name                 = "postgresql"
  resource_group_name  = azurerm_resource_group.staging.name
  virtual_network_name = azurerm_virtual_network.staging.name
  address_prefixes     = ["10.40.1.0/28"]
  service_endpoints    = ["Microsoft.Storage"]

  delegation {
    name = "postgresql"
    service_delegation {
      name    = "Microsoft.DBforPostgreSQL/flexibleServers"
      actions = ["Microsoft.Network/virtualNetworks/subnets/join/action"]
    }
  }
}

resource "azurerm_private_dns_zone" "postgresql" {
  name                = "${local.name}.postgres.database.azure.com"
  resource_group_name = azurerm_resource_group.staging.name
  tags                = local.tags
}

resource "azurerm_private_dns_zone_virtual_network_link" "postgresql" {
  name                  = "smartqueue-mvp"
  resource_group_name   = azurerm_resource_group.staging.name
  private_dns_zone_name = azurerm_private_dns_zone.postgresql.name
  virtual_network_id    = azurerm_virtual_network.staging.id
  tags                  = local.tags
}

resource "azurerm_postgresql_flexible_server" "staging" {
  name                              = "pg-${local.name}"
  resource_group_name               = azurerm_resource_group.staging.name
  location                          = azurerm_resource_group.staging.location
  version                           = "17"
  zone                              = "2"
  sku_name                          = "B_Standard_B1ms"
  storage_mb                        = 32768
  administrator_login               = "smartqueueadmin"
  administrator_password_wo         = var.postgresql_admin_password
  administrator_password_wo_version = 1
  delegated_subnet_id               = azurerm_subnet.postgresql.id
  private_dns_zone_id               = azurerm_private_dns_zone.postgresql.id
  public_network_access_enabled     = false
  tags                              = local.tags

  depends_on = [azurerm_private_dns_zone_virtual_network_link.postgresql]
}

resource "azurerm_postgresql_flexible_server_database" "smartqueue" {
  name      = "smartqueue"
  server_id = azurerm_postgresql_flexible_server.staging.id
  charset   = "UTF8"
  collation = "en_US.utf8"
}
