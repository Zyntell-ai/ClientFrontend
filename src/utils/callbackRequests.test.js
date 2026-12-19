// Run: npm test  (Node's built-in test runner — no extra dependencies)
// Callback requests page + booking lifecycle details (voice bookings: request → Confirm / Cancel → WhatsApp; reschedules)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CALLBACK_STATUS_META, nextCallbackActions, preferredTimeLabel, phoneSourceLabel, pendingCount,
} from './callbacks.js'
import { bookingNotificationRows, awaitsBusinessDecision, voiceDecisionHint, rescheduleRows } from './bookingLifecycle.js'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('callback statuses: every backend status has a label; actions move between them', () => {
  for (const s of ['PENDING', 'CONTACTED', 'COMPLETED']) assert.ok(CALLBACK_STATUS_META[s].label)
  assert.deepEqual(nextCallbackActions('PENDING').map((a) => a.status), ['CONTACTED', 'COMPLETED'])
  assert.deepEqual(nextCallbackActions('CONTACTED').map((a) => a.status), ['COMPLETED', 'PENDING'])
  assert.deepEqual(nextCallbackActions('COMPLETED').map((a) => a.status), ['PENDING'])
  assert.deepEqual(nextCallbackActions('WHATEVER'), [])
})

test('callback display: no preferred time is "Any time" (never invented); number source; pending count', () => {
  assert.equal(preferredTimeLabel(null), 'Any time')
  assert.equal(preferredTimeLabel(' after 5 pm '), 'after 5 pm')
  assert.equal(phoneSourceLabel('calling_number'), 'The number they called from')
  assert.equal(phoneSourceLabel('provided'), 'A number they gave')
  assert.equal(pendingCount([{ status: 'PENDING' }, { status: 'COMPLETED' }, { status: 'PENDING' }]), 2)
})

test('callbacks page: only the business-scoped API, route and navigation are wired; no outbound call is placed', () => {
  const page = read('../pages/callbacks/CallbacksPage.jsx')
  const api = read('../api/callbacks.api.js')
  assert.match(api, /apiClient\.get\('\/api\/callbacks'/)
  assert.match(api, /apiClient\.patch\(`\/api\/callbacks\/\$\{id\}\/status`/)
  assert.match(page, /callbacksApi\.list/)
  assert.doesNotMatch(page, /exotel|outbound|placeCall/i)
  assert.match(read('../App.jsx'), /path="\/callbacks" element=\{<RequireAuth><CallbacksPage \/><\/RequireAuth>\}/)
  assert.match(read('../components/layout/Sidebar.jsx'), /to: '\/callbacks'/)
})

test('voice booking: waits for the business; Confirm / Cancel explained; other bookings get no hint', () => {
  assert.equal(awaitsBusinessDecision({ source: 'voice', status: 'PENDING' }), true)
  assert.equal(awaitsBusinessDecision({ source: 'voice', status: 'CONFIRMED' }), false)
  assert.equal(awaitsBusinessDecision({ source: 'whatsapp', status: 'PENDING' }), false)
  assert.match(voiceDecisionHint({ source: 'voice', status: 'PENDING' }), /Confirm sends the customer a WhatsApp confirmation/)
  assert.equal(voiceDecisionHint({ source: 'whatsapp', status: 'PENDING' }), null)
})

test('WhatsApp message rows: typed, ordered, honest wording (accepted ≠ delivered), template waiting shown', () => {
  const rows = bookingNotificationRows({ notifications: {
    confirmed: { status: 'pending', reason: 'TEMPLATE_NOT_CONFIGURED' },
    requestAck: { status: 'accepted' },
  } })
  assert.deepEqual(rows.map((r) => [r.type, r.statusText]), [
    ['requestAck', 'Sent to WhatsApp'],
    ['confirmed', 'Waiting for the WhatsApp template'],
  ])
  assert.deepEqual(bookingNotificationRows({}), [])
})

test('reschedule history: newest first, raw values kept for formatting', () => {
  const rows = rescheduleRows({ rescheduleHistory: [
    { oldScheduledAt: 'a', newScheduledAt: 'b', changedAt: 't1', changedBy: 'CUSTOMER', channel: 'voice' },
    { oldScheduledAt: 'b', newScheduledAt: 'c', changedAt: 't2', changedBy: 'CUSTOMER', channel: 'voice' },
  ] })
  assert.deepEqual(rows.map((r) => [r.from, r.to]), [['b', 'c'], ['a', 'b']])
  assert.deepEqual(rescheduleRows({}), [])
})

test('settings: the auto-confirm toggle says phone bookings always wait for confirmation', () => {
  assert.match(read('../pages/settings/SettingsPage.jsx'), /Bookings made by phone with your AI receptionist always wait for you to confirm them/)
})
