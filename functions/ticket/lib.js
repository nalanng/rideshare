'use strict';

const path = require('node:path');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');

// DejaVu covers Turkish characters (ı, ş, ğ, İ) that the built-in PDF fonts cannot show.
const FONT_DIR = path.join(path.dirname(require.resolve('dejavu-fonts-ttf/package.json')), 'ttf');
const FONT_REGULAR = path.join(FONT_DIR, 'DejaVuSans.ttf');
const FONT_BOLD = path.join(FONT_DIR, 'DejaVuSans-Bold.ttf');

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Decodes the Pub/Sub CloudEvent sent by the API (BookingConfirmedMessage in
 * app/api/RideShare.Api/GoogleCloud/PubSubBookingPublisher.cs). Returns null if invalid.
 */
function parseBookingMessage(cloudEvent) {
  const encoded = cloudEvent?.data?.message?.data;
  if (!encoded) return null;
  let msg;
  try {
    msg = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  } catch {
    return null;
  }
  if (!GUID.test(msg.bookingId ?? '') || !GUID.test(msg.tripId ?? '')) return null;
  if (!msg.origin || !msg.destination || !msg.departureTime || !(msg.seats >= 1)) return null;
  return msg;
}

/** Must match TicketNames.For in the API: tickets/{bookingId without dashes}.pdf */
function ticketObjectName(bookingId) {
  return `tickets/${bookingId.replace(/-/g, '').toLowerCase()}.pdf`;
}

function formatDeparture(iso, timeZone) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** Renders the ticket as a PDF buffer. */
async function renderTicketPdf(booking, { timeZone = 'Europe/Istanbul' } = {}) {
  const qr = await QRCode.toBuffer(`RIDESHARE:${booking.bookingId}`, { margin: 1, width: 300 });

  const doc = new PDFDocument({ size: 'A5', margin: 40, info: { Title: 'RideShare ticket' } });
  doc.registerFont('Regular', FONT_REGULAR);
  doc.registerFont('Bold', FONT_BOLD);
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const accent = '#2f6fdf';
  doc.rect(0, 0, doc.page.width, 70).fill(accent);
  doc.fillColor('#ffffff').fontSize(22).font('Bold').text('RideShare', 40, 24);
  doc.fontSize(10).font('Regular').text('Boarding pass', 40, 50);

  doc.fillColor('#1f2328').moveDown(3);
  doc.font('Bold').fontSize(16).text(`${booking.origin}  →  ${booking.destination}`, 40, 100, { width: doc.page.width - 80 });
  doc.font('Regular').fontSize(11).fillColor('#6b7078')
    .text(formatDeparture(booking.departureTime, timeZone), 40, doc.y + 4);

  const rows = [
    ['Passenger', booking.passengerName],
    ['Driver', booking.driverName],
    ['Car', booking.carDescription || '-'],
    ['Seats', String(booking.seats)],
    ['Price per seat', booking.pricePerSeat == null ? 'Free' : `${Number(booking.pricePerSeat).toFixed(2)}`],
    ['Booking', booking.bookingId],
  ];
  let y = Math.max(160, doc.y + 20);
  const qrTop = y;
  for (const [label, value] of rows) {
    doc.font('Regular').fillColor('#6b7078').fontSize(9).text(label.toUpperCase(), 40, y);
    doc.fillColor('#1f2328').fontSize(12).text(value, 40, y + 12, { width: 220 });
    y += 38;
  }

  doc.image(qr, doc.page.width - 40 - 130, qrTop, { width: 130 });
  doc.fillColor('#6b7078').fontSize(8)
    .text('Show this code to the driver', doc.page.width - 40 - 130, qrTop + 136, { width: 130, align: 'center' });

  doc.end();
  return done;
}

module.exports = { parseBookingMessage, ticketObjectName, renderTicketPdf, formatDeparture };
