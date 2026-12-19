/**
 * @file        callbacks.api.js
 * @description Callback requests recorded by the AI receptionist — only this business's own (the backend scopes every
 *              request to the logged-in business).
 *   GET   /api/callbacks?status=PENDING|CONTACTED|COMPLETED → { callbacks }
 *   PATCH /api/callbacks/:id/status { status }               → { callback }
 */
import apiClient from './apiClient'

export const callbacksApi = {
  list: ({ status } = {}) => apiClient.get('/api/callbacks', { params: { status: status || undefined } }),
  updateStatus: (id, status) => apiClient.patch(`/api/callbacks/${id}/status`, { status }),
}
