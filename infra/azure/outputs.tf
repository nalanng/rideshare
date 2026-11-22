output "resource_group_name" {
  value = azurerm_resource_group.main.name
}

output "api_url" {
  value = local.api_url
}

output "static_web_app_name" {
  value = azurerm_static_web_app.web.name
}

output "static_web_app_hostname" {
  value = azurerm_static_web_app.web.default_host_name
}

output "api_identity_principal_id" {
  description = "Object ID of the API managed identity; trusted by Google Cloud in infra/gcp."
  value       = azurerm_user_assigned_identity.api.principal_id
}

output "tenant_id" {
  value = data.azurerm_client_config.current.tenant_id
}

output "key_vault_name" {
  value = azurerm_key_vault.main.name
}

# Re-exported from infra/identity so CI only needs this stack's outputs to build the front end.
output "spa_client_id" {
  value = local.identity.spa_client_id
}

output "api_scope" {
  value = local.identity.api_scope
}
