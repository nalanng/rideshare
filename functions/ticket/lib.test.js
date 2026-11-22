'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseBookingMessage, ticketObjectName, renderTicketPdf, formatDeparture } = require('./lib');

const booking = {
  bookingId: '0f8fad5b-d9cb-469f-a165-70867728950e',
  tripId: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  passengerName: 'Ayşe Yılmaz',
  driverName: 'Nalan',
  origin: 'Konyaaltı',
  destination: 'Akdeniz University',
  departureTime: '2026-12-01T05:30:00Z',
  seats: 2,
  pricePerSeat: 40,
  carDescription: 'Grey Clio, 07 ABC 123',
};

const asEvent = (obj) => ({ data: { message: { data: Buffer.from(JSON.stringify(obj)).toString('base64') } } });

test('parses a valid Pub/Sub booking message', () => {
  assert.deepEqual(parseBookingMessage(asEvent(booking)), booking);
});

test('rejects invalid messages', () => {
  assert.equal(parseBookingMessage({}), null);
  assert.equal(parseBookingMessage({ data: { message: { data: 'not-base64-json' } } }), null);
  assert.equal(parseBookingMessage(asEvent({ ...booking, bookingId: '../x' })), null);
  assert.equal(parseBookingMessage(asEvent({ ...booking, seats: 0 })), null);
});

test('ticket object name matches the API convention', () => {
  assert.equal(ticketObjectName(booking.bookingId), 'tickets/0f8fad5bd9cb469fa16570867728950e.pdf');
});

test('formats departure in the configured time zone', () => {
  assert.match(formatDeparture(booking.departureTime, 'Europe/Istanbul'), /08:30/);
});

test('renders a PDF', async () => {
  const pdf = await renderTicketPdf(booking);
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdf.length > 1000);
});
