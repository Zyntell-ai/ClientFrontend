// Run: npm test  (Node's built-in test runner — no extra dependencies)
// Settings → Phone Integration → Disconnect: confirmation content, post-disconnect guidance, error handling.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  DISCONNECT_CONFIRM_POINTS, DISCONNECT_ACK_LABEL, DISCONNECTED_WARNING, GENERIC_TURN_OFF_STEPS,
  disconnectGuidance, canDisconnect, disconnectErrorMessage,
} from './phoneIntegrationDisconnect.js'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const page = read('../pages/settings/PhoneIntegrationTab.jsx')

test('confirmation explains the four required points', () => {
  const text = DISCONNECT_CONFIRM_POINTS.join(' ')
  assert.match(text, /Zyntell will disconnect this phone integration/)
  assert.match(text, /must separately switch off Busy, No Answer and Unreachable forwarding/)
  assert.match(text, /stays assigned to your business and is not deleted/)
  assert.match(text, /past forwarding test records are kept/)
  assert.match(DISCONNECT_ACK_LABEL, /switch off call forwarding on my phone myself/)
})

test('the exact post-disconnect warning is used', () => {
  assert.equal(DISCONNECTED_WARNING, 'Your Zyntell phone integration has been disconnected. However, your mobile operator may still forward calls to your Exotel number. Please disable Busy, No Answer and Unreachable forwarding in your phone settings or contact your operator.')
})

test('guidance: operator steps and ONLY backend-returned codes; platform steps for Android / iPhone', () => {
  const data = { turnOffForwarding: { steps: [{ text: 'Phone settings → Call → …' }], codes: [{ code: '*413', condition: 'all' }] } }
  const a = disconnectGuidance(data, 'android')
  assert.equal(a.warning, DISCONNECTED_WARNING)
  assert.deepEqual(a.operatorSteps, ['Phone settings → Call → …'])
  assert.deepEqual(a.codes.map((c) => c.code), ['*413'])
  assert.deepEqual(a.platformSteps, GENERIC_TURN_OFF_STEPS.android)
  assert.deepEqual(disconnectGuidance(data, 'ios').platformSteps, GENERIC_TURN_OFF_STEPS.ios)
  assert.equal(disconnectGuidance(data, null).platformSteps.length, GENERIC_TURN_OFF_STEPS.android.length + GENERIC_TURN_OFF_STEPS.ios.length)
  // no backend codes (e.g. Airtel — none verified) → none shown; the helper never invents one
  assert.deepEqual(disconnectGuidance({ turnOffForwarding: { steps: [], codes: [] } }, 'ios').codes, [])
  assert.deepEqual(disconnectGuidance({}, 'android').codes, [])
  assert.equal(disconnectGuidance(null), null)
})

test('no dial code appears anywhere in the frontend guidance text', () => {
  const all = [...DISCONNECT_CONFIRM_POINTS, DISCONNECTED_WARNING, ...GENERIC_TURN_OFF_STEPS.android, ...GENERIC_TURN_OFF_STEPS.ios].join(' ')
  assert.doesNotMatch(all, /[*#]\d{2,}/)
  assert.doesNotMatch(read('./phoneIntegrationDisconnect.js'), /'[*#]\d{2,}/)
})

test('disconnect is offered only when there is something to disconnect', () => {
  for (const s of ['pending_verification', 'awaiting_tests', 'partially_active', 'active']) assert.equal(canDisconnect(s), true)
  for (const s of ['not_registered', 'disconnected', undefined, null, '']) assert.equal(canDisconnect(s), false)
})

test('errors: clear messages, no internals', () => {
  assert.match(disconnectErrorMessage({ response: { status: 404 } }), /no phone integration to disconnect/)
  assert.match(disconnectErrorMessage({ response: { status: 401 } }), /session has expired/)
  assert.match(disconnectErrorMessage({}), /nothing was changed/)
  assert.equal(disconnectErrorMessage({ response: { status: 500, data: { error: 'Something failed' } } }), 'Something failed')
  assert.equal(disconnectErrorMessage({ response: { status: 500, data: {} } }), 'Could not disconnect. Please try again.')
})

test('page: visible button in the status card, explicit confirmation required, errors shown in the dialog', () => {
  assert.match(page, /Disconnect Phone Integration<\/Button>|> Disconnect Phone Integration\n/)
  assert.match(page, /onClick=\{\(\) => setConfirmDisconnect\(true\)\}/)
  assert.match(page, /disabled=\{!disconnectAck \|\| disconnect\.isPending\}/) // no disconnect without the checkbox
  assert.match(page, /onError: \(e\) => setDisconnectError\(disconnectErrorMessage\(e\)\)/)
  assert.match(page, /\{disconnectError && <Alert type="error">\{disconnectError\}<\/Alert>\}/)
  assert.match(page, /const closeDisconnect = \(\) => \{ setConfirmDisconnect\(false\); setDisconnectAck\(false\); setDisconnectError\(null\) \}/)
  assert.match(page, /phoneIntegrationApi\.disconnect/)
})

test('page: guidance stays visible while disconnected and is hidden again after reconnecting', () => {
  assert.match(page, /const guidance = status === 'disconnected'/)
  assert.match(page, /\{!registered && <RegisterCard onRegistered=\{refresh\} \/>\}/) // reconnection = the normal registration
})
