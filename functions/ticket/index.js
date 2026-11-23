'use strict';

const functions = require('@google-cloud/functions-framework');
const { Storage } = require('@google-cloud/storage');
const { GoogleAuth } = require('google-auth-library');
const { parseBookingMessage, ticketObjectName, renderTicketPdf } = require('./lib');

const BUCKET = process.env.TICKETS_BUCKET;
const API_BASE_URL = process.env.API_BASE_URL; // e.g. https://rideshare-api.<env>.azurecontainerapps.io
const API_AUDIENCE = process.env.API_AUDIENCE || API_BASE_URL;
const TIME_ZONE = process.env.TICKET_TIME_ZONE || 'Europe/Istanbul';

const storage = new Storage();
const auth = new GoogleAuth();

/**
 * Triggered by a Pub/Sub message (google.cloud.pubsub.topic.v1.messagePublished), not by HTTP.
 * The API on Azure publishes one message per confirmed booking. The function renders a
 * PDF ticket with a QR code, stores it in the private bucket and reports back to the API
 * with a Google-signed ID token (no shared secret).
 */
functions.cloudEvent('generateTicket', async (cloudEvent) => {
  const booking = parseBookingMessage(cloudEvent);
  if (!booking) {
    console.warn(JSON.stringify({ message: 'Ignoring invalid message', id: cloudEvent?.id }));
    return;
  }

  const objectName = ticketObjectName(booking.bookingId);
  try {
    const pdf = await renderTicketPdf(booking, { timeZone: TIME_ZONE });
    await storage.bucket(BUCKET).file(objectName).save(pdf, {
      contentType: 'application/pdf',
      resumable: false,
      metadata: { metadata: { bookingId: booking.bookingId, tripId: booking.tripId } },
    });
    await notifyApi(booking.bookingId, { success: true, ticketObjectName: objectName });
    console.log(JSON.stringify({ message: 'Ticket created', bookingId: booking.bookingId, objectName }));
  } catch (err) {
    console.error(JSON.stringify({ message: 'Ticket failed', bookingId: booking.bookingId, error: describeError(err) }));
    await notifyApi(booking.bookingId, { success: false, error: describeError(err).slice(0, 500) }).catch((e) =>
      console.error(JSON.stringify({ message: 'Callback failed', bookingId: booking.bookingId, error: describeError(e) })));
  }
});

/** HTTP errors from the API often have an empty body, so keep the status code in the log. */
function describeError(err) {
  const status = err?.response?.status ?? err?.status;
  const text = String(err?.message || err);
  return status ? `HTTP ${status} ${text}`.trim() : text;
}

async function notifyApi(bookingId, body) {
  const client = await auth.getIdTokenClient(API_AUDIENCE);
  await client.request({
    url: `${API_BASE_URL}/internal/bookings/${bookingId}/ticket`,
    method: 'POST',
    data: body,
    timeout: 30000, // the API container may be scaling up from zero
  });
}
