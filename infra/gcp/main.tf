# Google Cloud stack: booking queue (Pub/Sub), private ticket storage and the
# queue-triggered ticket function. Applied by GitHub Actions after infra/azure
# (it needs the API URL and the API's managed identity).

terraform {
  required_version = ">= 1.9"
  required_providers {
    google  = { source = "hashicorp/google", version = ">= 6.0, < 8.0" }
    archive = { source = "hashicorp/archive", version = "~> 2.4" }
    time    = { source = "hashicorp/time", version = "~> 0.12" }
  }
  backend "gcs" {
    prefix = "gcp"
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

data "terraform_remote_state" "azure" {
  backend = "azurerm"
  config = {
    resource_group_name  = var.tfstate_resource_group
    storage_account_name = var.tfstate_storage_account
    container_name       = "tfstate"
    key                  = "azure.tfstate"
    use_azuread_auth     = true
  }
}

locals {
  azure  = data.terraform_remote_state.azure.outputs
  labels = { project = var.prefix, environment = var.environment, managed-by = "terraform" }

  # Must match the names infra/azure passes to the API.
  tickets_bucket_name = "${var.project_id}-${var.prefix}-tickets"
  booking_topic_name  = "${var.prefix}-bookings"

  # The Container App's managed identity, as seen through the azure-pool (created in bootstrap/gcp).
  azure_api_principal = "principal://iam.googleapis.com/projects/${var.project_number}/locations/global/workloadIdentityPools/azure-pool/subject/${local.azure.api_identity_principal_id}"
}

resource "google_project_service" "apis" {
  for_each = toset([
    "storage.googleapis.com",
    "pubsub.googleapis.com",
    "cloudfunctions.googleapis.com",
    "run.googleapis.com",
    "cloudbuild.googleapis.com",
    "artifactregistry.googleapis.com",
    "eventarc.googleapis.com",
    "iamcredentials.googleapis.com",
    "logging.googleapis.com",
  ])
  service            = each.value
  disable_on_destroy = false
}

# --------------------------------------------------------------- object storage
resource "google_storage_bucket" "tickets" {
  name                        = local.tickets_bucket_name
  location                    = upper(var.region) # single region, inside the always-free tier
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced" # private: only short-lived signed URLs give access
  force_destroy               = true       # allows `terraform destroy` after the demo
  labels                      = merge(local.labels, { purpose = "ticket-pdfs" })

  soft_delete_policy {
    retention_duration_seconds = 0 # no paid soft-delete copies for a demo bucket
  }

  # Tickets are useless after the trip; keep storage near zero.
  lifecycle_rule {
    condition { age = 90 }
    action { type = "Delete" }
  }

  depends_on = [google_project_service.apis]
}

# ------------------------------------------------------------- booking queue
resource "google_pubsub_topic" "bookings" {
  name                       = local.booking_topic_name
  labels                     = merge(local.labels, { purpose = "booking-events" })
  message_retention_duration = "86400s"
  depends_on                 = [google_project_service.apis]
}

# ------------------------------------- the API's identity on Google Cloud
# The Azure API acts as this service account: it signs ticket download URLs with it.
resource "google_service_account" "api" {
  account_id   = "${var.prefix}-api"
  display_name = "RideShare API (runs on Azure)"
}

# Signed URLs act with this account's permissions: read-only on tickets.
resource "google_storage_bucket_iam_member" "api_reads_tickets" {
  bucket = google_storage_bucket.tickets.name
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.api.email}"
}

# Only the API's managed identity may sign as this account (signBlob). No key exists.
resource "google_service_account_iam_member" "azure_api_can_sign" {
  service_account_id = google_service_account.api.name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = local.azure_api_principal
}

# The API publishes booking messages. The federated principal is used in Azure;
# the service account is used for local development (ADC impersonation).
resource "google_pubsub_topic_iam_member" "publishers" {
  for_each = {
    azure_api = local.azure_api_principal
    api_sa    = "serviceAccount:${google_service_account.api.email}"
  }
  topic  = google_pubsub_topic.bookings.name
  role   = "roles/pubsub.publisher"
  member = each.value
}

# ------------------------------------------------------------ ticket function
resource "google_service_account" "ticket" {
  account_id   = "${var.prefix}-ticket"
  display_name = "RideShare ticket function"
}

resource "google_storage_bucket_iam_member" "ticket_writes_tickets" {
  bucket = google_storage_bucket.tickets.name
  role   = "roles/storage.objectUser"
  member = "serviceAccount:${google_service_account.ticket.email}"
}

# Dedicated build account: newer projects no longer give the default compute
# account the permissions Cloud Build needs.
resource "google_service_account" "builder" {
  account_id   = "${var.prefix}-builder"
  display_name = "RideShare function builder"
}

resource "google_project_iam_member" "builder" {
  for_each = toset([
    "roles/cloudbuild.builds.builder",
    "roles/logging.logWriter",
    "roles/artifactregistry.writer",
    "roles/storage.objectViewer",
  ])
  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.builder.email}"
}

# New IAM grants take a minute or two to reach Cloud Build. Without this wait a fresh
# deploy (for example after `terraform destroy`) starts the build too early and fails
# with "Access to bucket gcf-v2-sources-… denied".
resource "time_sleep" "builder_iam" {
  create_duration = "90s"
  triggers        = { roles = join(",", sort(keys(google_project_iam_member.builder))) }
  depends_on      = [google_project_iam_member.builder]
}

# Function source: zipped from the repository on every apply; a new hash redeploys.
data "archive_file" "ticket" {
  type        = "zip"
  source_dir  = "${path.module}/../../functions/ticket"
  output_path = "${path.module}/.build/ticket.zip"
  excludes    = ["node_modules", "node_modules/**", "lib.test.js"]
}

resource "google_storage_bucket" "function_source" {
  name                        = "${var.project_id}-${var.prefix}-gcf-source"
  location                    = upper(var.region)
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = true
  labels                      = local.labels

  soft_delete_policy {
    retention_duration_seconds = 0
  }

  depends_on = [google_project_service.apis]
}

resource "google_storage_bucket_object" "ticket_source" {
  name   = "ticket-${data.archive_file.ticket.output_md5}.zip"
  bucket = google_storage_bucket.function_source.name
  source = data.archive_file.ticket.output_path
}

resource "google_cloudfunctions2_function" "ticket" {
  name     = "${var.prefix}-ticket"
  location = var.region
  labels   = local.labels

  build_config {
    runtime         = "nodejs22"
    entry_point     = "generateTicket"
    service_account = google_service_account.builder.id
    source {
      storage_source {
        bucket = google_storage_bucket.function_source.name
        object = google_storage_bucket_object.ticket_source.name
      }
    }
  }

  service_config {
    min_instance_count    = 0 # scale to zero
    max_instance_count    = 2
    available_memory      = "256M"
    timeout_seconds       = 60
    ingress_settings      = "ALLOW_INTERNAL_ONLY"
    service_account_email = google_service_account.ticket.email
    environment_variables = {
      TICKETS_BUCKET   = google_storage_bucket.tickets.name
      API_BASE_URL     = local.azure.api_url
      API_AUDIENCE     = local.azure.api_url
      TICKET_TIME_ZONE = var.ticket_time_zone
    }
  }

  # Event trigger (not HTTP): runs for every message published to the booking topic.
  event_trigger {
    trigger_region        = var.region
    event_type            = "google.cloud.pubsub.topic.v1.messagePublished"
    pubsub_topic          = google_pubsub_topic.bookings.id
    retry_policy          = "RETRY_POLICY_DO_NOT_RETRY" # failures are reported to the API; users can retry
    service_account_email = google_service_account.ticket.email
  }

  depends_on = [time_sleep.builder_iam]
}

# Eventarc delivers the Pub/Sub message by invoking the underlying Cloud Run service.
resource "google_cloud_run_service_iam_member" "ticket_invoker" {
  location = var.region
  service  = google_cloudfunctions2_function.ticket.name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${google_service_account.ticket.email}"
}
