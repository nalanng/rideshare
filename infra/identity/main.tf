# Microsoft Entra ID app registrations.
#
# Applied from your workstation (`az login`), not from CI: creating app
# registrations needs Microsoft Graph permissions, and granting those to the
# GitHub identity would need tenant-admin consent. State is remote like every
# other stack. See README "Deployment order".
#
#   rideshare-api             exposes the Rides.ReadWrite scope; the API validates its tokens
#   rideshare-spa             the React app (MSAL, auth code + PKCE)
#   rideshare-gcp-federation  only an audience: the API's managed identity asks Entra
#                              for a token with this audience and Google STS accepts it

terraform {
  required_version = ">= 1.9"
  required_providers {
    azuread = { source = "hashicorp/azuread", version = "~> 3.0" }
    random  = { source = "hashicorp/random", version = "~> 3.6" }
  }
  backend "azurerm" {
    container_name   = "tfstate"
    key              = "identity.tfstate"
    use_azuread_auth = true
  }
}

provider "azuread" {}

data "azuread_client_config" "current" {}

# The SPA redirect URI needs the Static Web App hostname, which the azure stack
# creates. First run: the azure state does not exist yet, so only localhost is
# registered. Re-apply this stack once after the first deploy.
data "terraform_remote_state" "azure" {
  backend = "azurerm"
  config = {
    resource_group_name  = var.tfstate_resource_group
    storage_account_name = var.tfstate_storage_account
    container_name       = "tfstate"
    key                  = "azure.tfstate"
    use_azuread_auth     = true
  }
  defaults = {
    static_web_app_hostname = ""
  }
}

locals {
  owners   = [data.azuread_client_config.current.object_id]
  swa_host = data.terraform_remote_state.azure.outputs.static_web_app_hostname
  spa_redirect_uris = compact([
    "http://localhost:5173/redirect.html",
    local.swa_host == "" ? "" : "https://${local.swa_host}/redirect.html",
  ])
}

# ------------------------------------------------------------------------ API
resource "random_uuid" "scope_id" {}

resource "azuread_application" "api" {
  display_name     = "${var.prefix}-api"
  owners           = local.owners
  sign_in_audience = "AzureADMyOrg"

  # The identifier URI is managed by azuread_application_identifier_uri below.
  lifecycle {
    ignore_changes = [identifier_uris]
  }

  api {
    requested_access_token_version = 2

    oauth2_permission_scope {
      id                         = random_uuid.scope_id.result
      value                      = "Rides.ReadWrite"
      type                       = "User"
      enabled                    = true
      admin_consent_display_name = "Use RideShare"
      admin_consent_description  = "Allows the app to manage the signed-in user's trips and bookings."
      user_consent_display_name  = "Use RideShare"
      user_consent_description   = "Allows the app to manage your trips and bookings."
    }
  }
}

resource "azuread_application_identifier_uri" "api" {
  application_id = azuread_application.api.id
  identifier_uri = "api://${azuread_application.api.client_id}"
}

resource "azuread_service_principal" "api" {
  client_id = azuread_application.api.client_id
  owners    = local.owners
}

# ------------------------------------------------------------------------ SPA
resource "azuread_application" "spa" {
  display_name     = "${var.prefix}-spa"
  owners           = local.owners
  sign_in_audience = "AzureADMyOrg"

  single_page_application {
    redirect_uris = local.spa_redirect_uris
  }

  required_resource_access {
    resource_app_id = azuread_application.api.client_id
    resource_access {
      id   = random_uuid.scope_id.result
      type = "Scope"
    }
  }
}

resource "azuread_service_principal" "spa" {
  client_id = azuread_application.spa.client_id
  owners    = local.owners
}

# Users are not asked to consent to our own API.
resource "azuread_application_pre_authorized" "spa" {
  application_id       = azuread_application.api.id
  authorized_client_id = azuread_application.spa.client_id
  permission_ids       = [random_uuid.scope_id.result]
}

# ------------------------------------------- audience for Azure → GCP federation
resource "azuread_application" "gcp_federation" {
  display_name     = "${var.prefix}-gcp-federation"
  owners           = local.owners
  sign_in_audience = "AzureADMyOrg"

  lifecycle {
    ignore_changes = [identifier_uris]
  }
}

resource "azuread_application_identifier_uri" "gcp_federation" {
  application_id = azuread_application.gcp_federation.id
  identifier_uri = "api://${azuread_application.gcp_federation.client_id}"
}

# A service principal must exist so managed identities can request tokens for it.
resource "azuread_service_principal" "gcp_federation" {
  client_id = azuread_application.gcp_federation.client_id
  owners    = local.owners
}
