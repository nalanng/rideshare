# Copy these into GitHub repository variables (not secrets).
output "github_variables" {
  value = {
    GCP_PROJECT_ID     = var.project_id
    GCP_PROJECT_NUMBER = data.google_project.this.number
    GCP_WIF_PROVIDER   = google_iam_workload_identity_pool_provider.github.name
    GCP_DEPLOYER_SA    = google_service_account.deployer.email
    GCP_TFSTATE_BUCKET = google_storage_bucket.tfstate.name
  }
}

output "azure_pool_id" {
  value = google_iam_workload_identity_pool.azure.workload_identity_pool_id
}
