# Azure stack: front end, API, database, secrets. Applied by GitHub Actions.

terraform {
  required_version = ">= 1.9"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = "~> 4.0" }
    azapi   = { source = "Azure/azapi", version = "~> 2.0" }
    random  = { source = "hashicorp/random", version = "~> 3.6" }
    time    = { source = "hashicorp/time", version = "~> 0.12" }
  }
  backend "azurerm" {
    container_name   = "tfstate"
    key              = "azure.tfstate"
    use_azuread_auth = true
  }
}

provider "azurerm" {
  features {
    key_vault {
      # The vault is recreated after every `terraform destroy`.
      purge_soft_delete_on_destroy = true
    }
  }
  subscription_id = var.subscription_id
  # Not in the provider's default registration set; a fresh subscription
  # otherwise fails with MissingSubscriptionRegistration for Microsoft.App.
  resource_providers_to_register = ["Microsoft.App"]
}

provider "azapi" {}

data "azurerm_client_config" "current" {}

data "terraform_remote_state" "identity" {
  backend = "azurerm"
  config = {
    resource_group_name  = var.tfstate_resource_group
    storage_account_name = var.tfstate_storage_account
    container_name       = "tfstate"
    key                  = "identity.tfstate"
    use_azuread_auth     = true
  }
}

locals {
  identity = data.terraform_remote_state.identity.outputs
  tags     = { project = var.prefix, environment = var.environment, owner = var.owner, managed-by = "terraform" }

  # Google Cloud names are deterministic so this stack does not depend on infra/gcp
  # (infra/gcp depends on this one). Keep in sync with infra/gcp/main.tf.
  gcp_tickets_bucket    = "${var.gcp_project_id}-${var.prefix}-tickets"
  gcp_booking_topic     = "${var.prefix}-bookings"
  gcp_api_sa_email      = "${var.prefix}-api@${var.gcp_project_id}.iam.gserviceaccount.com"
  gcp_function_sa_email = "${var.prefix}-ticket@${var.gcp_project_id}.iam.gserviceaccount.com"
  api_name              = "${var.prefix}-api"
  api_url               = "https://${local.api_name}.${azurerm_container_app_environment.main.default_domain}"
  static_web_app_origin = "https://${azurerm_static_web_app.web.default_host_name}"
}

resource "random_string" "suffix" {
  length  = 5
  upper   = false
  special = false
}

resource "azurerm_resource_group" "main" {
  name     = "${var.prefix}-${var.environment}-rg"
  location = var.location
  tags     = local.tags
}

# ------------------------------------------------------------------- front end
resource "azurerm_static_web_app" "web" {
  name                = "${var.prefix}-web"
  resource_group_name = azurerm_resource_group.main.name
  location            = var.static_web_app_location
  sku_tier            = "Free"
  sku_size            = "Free"
  tags                = local.tags

  # The deploy step records the GitHub repository on the app; Terraform does not manage it.
  lifecycle {
    ignore_changes = [repository_url, repository_branch]
  }
}

# ----------------------------------------------------------------------- identity
# User-assigned, so its principal ID exists before the app starts and can be
# trusted by Google Cloud (infra/gcp) and by Key Vault.
resource "azurerm_user_assigned_identity" "api" {
  name                = "${var.prefix}-api-id"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  tags                = local.tags
}

# ---------------------------------------------------------------------- secrets
resource "azurerm_key_vault" "main" {
  name                       = "${var.prefix}-kv-${random_string.suffix.result}"
  resource_group_name        = azurerm_resource_group.main.name
  location                   = azurerm_resource_group.main.location
  tenant_id                  = data.azurerm_client_config.current.tenant_id
  sku_name                   = "standard"
  rbac_authorization_enabled = true
  soft_delete_retention_days = 7
  purge_protection_enabled   = false
  tags                       = local.tags
}

resource "azurerm_role_assignment" "api_reads_secrets" {
  scope                = azurerm_key_vault.main.id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_user_assigned_identity.api.principal_id
}

# The pipeline identity writes the generated connection string.
resource "azurerm_role_assignment" "deployer_writes_secrets" {
  scope                = azurerm_key_vault.main.id
  role_definition_name = "Key Vault Secrets Officer"
  principal_id         = data.azurerm_client_config.current.object_id
}

# The project admin (whoever applies infra/identity) can see which secrets exist
# and when they changed, but not their values.
resource "azurerm_role_assignment" "admin_reads_vault_metadata" {
  scope                = azurerm_key_vault.main.id
  role_definition_name = "Key Vault Reader"
  principal_id         = local.identity.admin_object_id
}

# RBAC assignments take a moment to propagate.
resource "time_sleep" "rbac" {
  depends_on      = [azurerm_role_assignment.deployer_writes_secrets, azurerm_role_assignment.api_reads_secrets]
  create_duration = "60s"
}

# ---------------------------------------------------------------------- database
resource "random_password" "sql_admin" {
  length           = 32
  special          = true
  override_special = "!#%*-_=+"
}

resource "azurerm_mssql_server" "main" {
  name                          = "${var.prefix}-sql-${random_string.suffix.result}"
  resource_group_name           = azurerm_resource_group.main.name
  location                      = var.sql_location
  version                       = "12.0"
  administrator_login           = "rideshareadmin"
  administrator_login_password  = random_password.sql_admin.result
  minimum_tls_version           = "1.2"
  public_network_access_enabled = true
  tags                          = local.tags
}

# "Allow Azure services" (the Container App has no static outbound IP on the consumption plan).
resource "azurerm_mssql_firewall_rule" "azure_services" {
  name             = "AllowAzureServices"
  server_id        = azurerm_mssql_server.main.id
  start_ip_address = "0.0.0.0"
  end_ip_address   = "0.0.0.0"
}

resource "azurerm_mssql_firewall_rule" "developer" {
  count            = var.developer_ip == "" ? 0 : 1
  name             = "Developer"
  server_id        = azurerm_mssql_server.main.id
  start_ip_address = var.developer_ip
  end_ip_address   = var.developer_ip
}

# Azure SQL Database free offer (100,000 vCore-seconds + 32 GB per month).
# azapi is used because the azurerm resource does not expose useFreeLimit.
resource "azapi_resource" "database" {
  type      = "Microsoft.Sql/servers/databases@2023-08-01"
  name      = "${var.prefix}-db"
  parent_id = azurerm_mssql_server.main.id
  location  = var.sql_location
  tags      = local.tags

  body = {
    sku = {
      name     = "GP_S_Gen5" # Azure stores GP_S_Gen5_2 as GP_S_Gen5 + capacity 2
      tier     = "GeneralPurpose"
      family   = "Gen5"
      capacity = 2
    }
    properties = {
      useFreeLimit                     = true
      freeLimitExhaustionBehavior      = "AutoPause" # never bill: pause until next month instead
      autoPauseDelay                   = 60
      minCapacity                      = 0.5
      maxSizeBytes                     = 34359738368
      requestedBackupStorageRedundancy = "Local"
      zoneRedundant                    = false
    }
  }
}

resource "azurerm_key_vault_secret" "sql_connection" {
  name         = "ConnectionStrings--Default"
  key_vault_id = azurerm_key_vault.main.id
  content_type = "text/plain"
  value = join(";", [
    "Server=tcp:${azurerm_mssql_server.main.fully_qualified_domain_name},1433",
    "Initial Catalog=${azapi_resource.database.name}",
    "User ID=${azurerm_mssql_server.main.administrator_login}",
    "Password=${random_password.sql_admin.result}",
    "Encrypt=True",
    "TrustServerCertificate=False",
    "Connection Timeout=90", # first connection may resume the paused database
  ])
  depends_on = [time_sleep.rbac]
}

# ------------------------------------------------------------------------- API
resource "azurerm_log_analytics_workspace" "main" {
  name                = "${var.prefix}-logs"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  sku                 = "PerGB2018"
  retention_in_days   = 30
  daily_quota_gb      = 0.1 # stays well inside the free 5 GB/month
  tags                = local.tags
}

resource "azurerm_container_app_environment" "main" {
  name                       = "${var.prefix}-env"
  resource_group_name        = azurerm_resource_group.main.name
  location                   = azurerm_resource_group.main.location
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id
  tags                       = local.tags

  # Azure puts new environments on the serverless Consumption workload profile by
  # itself. Declaring it would force a replacement, so Terraform leaves it alone.
  lifecycle {
    ignore_changes = [workload_profile]
  }
}

resource "azurerm_container_app" "api" {
  name                         = local.api_name
  resource_group_name          = azurerm_resource_group.main.name
  container_app_environment_id = azurerm_container_app_environment.main.id
  revision_mode                = "Single"
  tags                         = local.tags

  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.api.id]
  }

  ingress {
    external_enabled = true
    target_port      = 8080
    transport        = "auto"
    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }

  template {
    min_replicas = 0 # scale to zero
    max_replicas = 1

    container {
      name   = "api"
      image  = var.api_image
      cpu    = 0.25
      memory = "0.5Gi"

      # Configuration only: no secrets. The connection string is read from Key Vault.
      dynamic "env" {
        for_each = {
          AZURE_CLIENT_ID                       = azurerm_user_assigned_identity.api.client_id
          KeyVault__Uri                         = azurerm_key_vault.main.vault_uri
          AzureAd__TenantId                     = local.identity.tenant_id
          AzureAd__ClientId                     = local.identity.api_client_id
          Gcp__Mode                             = "AzureFederation"
          Gcp__ProjectId                        = var.gcp_project_id
          Gcp__ProjectNumber                    = var.gcp_project_number
          Gcp__TicketsBucket                    = local.gcp_tickets_bucket
          Gcp__BookingTopic                     = local.gcp_booking_topic
          Gcp__ApiServiceAccountEmail           = local.gcp_api_sa_email
          Gcp__WorkloadIdentityPoolId           = "azure-pool"
          Gcp__WorkloadIdentityProviderId       = "azure-api"
          Gcp__AzureTokenAudience               = local.identity.gcp_federation_audience
          Callback__Audience                    = local.api_url
          Callback__FunctionServiceAccountEmail = local.gcp_function_sa_email
          Cors__AllowedOrigins__0               = local.static_web_app_origin
          Cors__AllowedOrigins__1               = "http://localhost:5173"
        }
        content {
          name  = env.key
          value = env.value
        }
      }

      liveness_probe {
        transport = "HTTP"
        port      = 8080
        path      = "/healthz"
      }
    }
  }

  # Set by Azure together with the environment's workload profile (see above).
  lifecycle {
    ignore_changes = [workload_profile_name]
  }

  depends_on = [azurerm_key_vault_secret.sql_connection]
}
