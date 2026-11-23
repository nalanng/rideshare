output "tenant_id" {
  value = data.azuread_client_config.current.tenant_id
}

output "api_client_id" {
  value = azuread_application.api.client_id
}

output "api_scope" {
  value = "api://${azuread_application.api.client_id}/Rides.ReadWrite"
}

output "spa_client_id" {
  value = azuread_application.spa.client_id
}

output "gcp_federation_audience" {
  description = "Audience of the managed-identity token that Google STS accepts."
  value       = "api://${azuread_application.gcp_federation.client_id}"
}

output "spa_redirect_uris" {
  value = local.spa_redirect_uris
}

# The person who applies this stack administers the project; infra/azure gives
# them read-only access to Key Vault metadata so they can see which secrets exist.
output "admin_object_id" {
  value = data.azuread_client_config.current.object_id
}
