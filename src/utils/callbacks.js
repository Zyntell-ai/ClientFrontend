/**
 * @file        callbacks.js
 * @description Display helpers for callback requests recorded by the AI receptionist (CallbacksPage). Only what the
 *              backend returns is shown — a missing preferred time stays "Any time" (the caller gave none), never a guess.
 */

export const CALLBACK_STATUS_META = {
  PENDING:   { label: 'To call back', color: 'amber', help: 'Nobody has called this customer back yet.' },
  CONTACTED: { label: 'Contacted',    color: 'blue',  help: 'Your team has contacted the customer.' },
  COMPLETED: { label: 'Completed',    color: 'green', help: 'The request is resolved.' },
}

export const CALLBACK_FILTERS = [
  { key: '', label: 'All' },
  { key: 'PENDING', label: 'To call back' },
  { key: 'CONTACTED', label: 'Contacted' },
  { key: 'COMPLETED', label: 'Completed' },
]

/** The next status actions offered for a request in a given status */
export const nextCallbackActions = (status) => {
  if (status === 'PENDING') return [{ status: 'CONTACTED', label: 'Mark contacted' }, { status: 'COMPLETED', label: 'Mark completed' }]
  if (status === 'CONTACTED') return [{ status: 'COMPLETED', label: 'Mark completed' }, { status: 'PENDING', label: 'Back to “to call back”' }]
  if (status === 'COMPLETED') return [{ status: 'PENDING', label: 'Reopen' }]
  return []
}

export const preferredTimeLabel = (v) => (typeof v === 'string' && v.trim() ? v.trim() : 'Any time')

/** "Calling number" / "Another number" — where the callback number came from */
export const phoneSourceLabel = (source) => (source === 'calling_number' ? 'The number they called from' : source === 'provided' ? 'A number they gave' : '—')

export const pendingCount = (callbacks = []) => callbacks.filter((c) => c?.status === 'PENDING').length
