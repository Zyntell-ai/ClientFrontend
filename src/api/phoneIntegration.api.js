/**
 * @file        phoneIntegration.api.js
 * @module      Phone Integration API
 * @project     ClientFrontend
 * @layer       API
 * @description Existing mobile number + Zyntell (Exotel) number forwarding — /api/phone-integration.
 *              The business is always taken from the session token on the server; no business id or Zyntell
 *              number is ever sent from here. Responses are { data }.
 */

import apiClient from './apiClient'

export const phoneIntegrationApi = {
  // [API CALL]: Current integration ({ integrationStatus: 'not_registered' } when none)
  status:       ()     => apiClient.get('/api/phone-integration/status'),
  // [API CALL]: Operator/device instructions — params { operator, devicePlatform } (defaults to the registered ones)
  instructions: (p)    => apiClient.get('/api/phone-integration/instructions', { params: p }),
  // [API CALL]: Register the existing number and send a verification code — { existingNumber, operator, devicePlatform }
  register:     (data) => apiClient.post('/api/phone-integration/register', data),
  // [API CALL]: Verify the code — { otp }
  verifyOtp:    (data) => apiClient.post('/api/phone-integration/verify-otp', data),
  // [API CALL]: Start a forwarding test — { type: 'busy'|'noAnswer'|'unreachable', testerNumber, replaceActive? }
  startTest:    (data) => apiClient.post('/api/phone-integration/test/start', data),
  // [API CALL]: Confirm a test after placing the call — { testId, dialledExistingNumber, heardAiReceptionist }
  confirmTest:  (data) => apiClient.post('/api/phone-integration/test/confirm', data),
  // [API CALL]: Disconnect (returns how to switch forwarding off on the phone)
  disconnect:   ()     => apiClient.delete('/api/phone-integration'),
}
