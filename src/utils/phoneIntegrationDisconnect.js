/**
 * @file        phoneIntegrationDisconnect.js
 * @description Pure helpers for Settings → Phone Integration → Disconnect (unit-tested in phoneIntegrationDisconnect.test.js).
 *              Zyntell cannot switch off forwarding on the business's phone: every text here says so. Operator dial codes
 *              are NEVER written here — only the backend returns codes, and only ones verified from an official operator
 *              page (services/phoneIntegration/forwardingInstructions.js).
 */

/** What the confirmation dialog must tell the business before it can disconnect */
export const DISCONNECT_CONFIRM_POINTS = [
  'Zyntell will disconnect this phone integration. Forwarding tests stop and your existing number is no longer marked as connected.',
  'Zyntell cannot change your phone or operator settings. You must separately switch off Busy, No Answer and Unreachable forwarding with your mobile operator.',
  'Your Zyntell (Exotel) number stays assigned to your business and is not deleted. Calls to it are handled exactly as before.',
  'Your past forwarding test records are kept. You can connect your number again later with a new verification code.',
]

export const DISCONNECT_ACK_LABEL = 'I understand that I must switch off call forwarding on my phone myself.'

/** Shown after disconnecting (same text the backend returns) */
export const DISCONNECTED_WARNING = 'Your Zyntell phone integration has been disconnected. However, your mobile operator may still forward calls to your Exotel number. Please disable Busy, No Answer and Unreachable forwarding in your phone settings or contact your operator.'

/** Platform guidance that needs no operator-specific facts (no dial codes) */
export const GENERIC_TURN_OFF_STEPS = {
  android: [
    'Open the Phone app → ⋮ menu → Settings → Calls (or Supplementary services) → Call forwarding.',
    'Turn off "When busy", "When unanswered" and "When unreachable". Choose "Voice calls" first if your phone asks.',
    'If these options are missing or greyed out, switch forwarding off in your operator\'s app or contact your operator.',
  ],
  ios: [
    'iPhone Settings → Phone → Call Forwarding controls "forward all calls" only — it cannot switch off busy, no-answer or unreachable forwarding.',
    'Switch those off in your operator\'s app (MyJio or Airtel Thanks) or contact your operator\'s customer care.',
  ],
}

/**
 * The guidance block to show after a disconnect, or while the integration is disconnected.
 * @param {Object|null} data - DELETE /api/phone-integration response data, or the disconnected status
 * @param {'android'|'ios'|null} devicePlatform
 * @returns {{ warning: string, operatorSteps: string[], codes: Array<{code: string, condition: string}>, platformSteps: string[] } | null}
 */
export function disconnectGuidance(data, devicePlatform = null) {
  if (!data) return null
  const t = data.turnOffForwarding || null
  return {
    warning: DISCONNECTED_WARNING,
    operatorSteps: (t?.steps || []).map((s) => s.text).filter(Boolean),
    // only codes the backend returned (verified from an official operator page) — never added here
    codes: (t?.codes || []).filter((c) => c && c.code),
    platformSteps: GENERIC_TURN_OFF_STEPS[devicePlatform] || [...GENERIC_TURN_OFF_STEPS.android, ...GENERIC_TURN_OFF_STEPS.ios],
  }
}

/** The disconnect button is only offered when there is something to disconnect */
export const canDisconnect = (status) => Boolean(status) && !['not_registered', 'disconnected'].includes(status)

/** User-facing error text for a failed disconnect (no backend internals) */
export function disconnectErrorMessage(err) {
  const status = err?.response?.status
  if (status === 404) return 'There is no phone integration to disconnect. Refresh the page.'
  if (status === 401) return 'Your session has expired. Sign in again and retry.'
  if (!err?.response) return 'Could not reach Zyntell. Check your connection and try again — nothing was changed.'
  return err?.response?.data?.error || 'Could not disconnect. Please try again.'
}
