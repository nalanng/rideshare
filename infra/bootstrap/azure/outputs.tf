# Copy these into GitHub: Settings → Secrets and variables → Actions → Variables.
# They are identifiers, not secrets; OIDC means there is no client secret at all.
output "github_variables" {
  value = {
    AZURE_CLIENT_ID        = azuread_application.github.client_id
    AZURE_TENANT_ID        = data.azuread_client_config.current.tenant_id
    AZURE_SUBSCRIPTION_ID  = var.subscription_id
    TFSTATE_RESOURCE_GROUP = azurerm_resource_group.tfstate.name
    TFSTATE_STORAGE        = azurerm_storage_account.tfstate.name
  }
}
