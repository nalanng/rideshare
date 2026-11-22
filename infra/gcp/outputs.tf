output "tickets_bucket" {
  value = google_storage_bucket.tickets.name
}

output "booking_topic" {
  value = google_pubsub_topic.bookings.name
}

output "api_service_account" {
  value = google_service_account.api.email
}

output "function_service_account" {
  value = google_service_account.ticket.email
}

output "function_name" {
  value = google_cloudfunctions2_function.ticket.name
}
