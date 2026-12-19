/**
 * @file        bookingLifecycle.js
 * @description Booking details shown with the dashboard's Confirm / Cancel actions:
 *              - phone (voice) bookings always wait for the business's Confirm — the customer gets a WhatsApp
 *                "request received" message after the call, and the confirmation only after Confirm;
 *              - the customer WhatsApp messages of a booking, per type, with honest wording ("accepted by WhatsApp" is
 *                not proof of delivery);
 *              - the reschedule history (same booking, moved by the customer).
 */

export const NOTIFICATION_LABELS = {
  requestAck: 'Request received',
  confirmed: 'Booking confirmed',
  declined: 'Request declined',
  rescheduled: 'Appointment moved',
}

const STATUS_TEXT = {
  pending: 'Waiting to send',
  accepted: 'Sent to WhatsApp',
  failed: 'Not sent',
  skipped: 'Not needed',
  unconfirmed: 'Outcome unknown',
}

/** [{ type, label, status, statusText }] for the booking's typed WhatsApp messages, in lifecycle order */
export const bookingNotificationRows = (booking) => {
  const n = booking?.notifications || {}
  return ['requestAck', 'confirmed', 'declined', 'rescheduled']
    .filter((type) => n[type])
    .map((type) => ({
      type,
      label: NOTIFICATION_LABELS[type],
      status: n[type].status || 'pending',
      statusText: n[type].reason === 'TEMPLATE_NOT_CONFIGURED' ? 'Waiting for the WhatsApp template' : (STATUS_TEXT[n[type].status] || '—'),
    }))
}

/** A phone booking still waiting for the business's decision */
export const awaitsBusinessDecision = (booking) => booking?.source === 'voice' && booking?.status === 'PENDING'

/** Hint shown next to Confirm / Cancel for a phone booking */
export const voiceDecisionHint = (booking) => (awaitsBusinessDecision(booking)
  ? 'Booked by phone — waiting for you. Confirm sends the customer a WhatsApp confirmation; Cancel tells them the request could not be confirmed.'
  : null)

/** Reschedule history, newest first: [{ from, to, at, by, channel }] (raw timestamp values — format in the UI) */
export const rescheduleRows = (booking) => (Array.isArray(booking?.rescheduleHistory) ? booking.rescheduleHistory : [])
  .map((h) => ({ from: h.oldScheduledAt, to: h.newScheduledAt, at: h.changedAt, by: h.changedBy || null, channel: h.channel || null }))
  .reverse()
