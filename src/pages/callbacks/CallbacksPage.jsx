/**
 * @file        CallbacksPage.jsx
 * @module      Callback requests
 * @project     ClientFrontend
 * @layer       Page
 * @description Callers who asked the AI receptionist for a call back from your team. Data comes only from
 *              GET /api/callbacks (this business only). Recording a request never places a call — your team calls
 *              the customer and updates the status here (To call back → Contacted → Completed).
 */
import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { PhoneOutgoing, RefreshCw } from 'lucide-react'
import DashboardLayout from '../../components/layout/DashboardLayout'
import { Card, Spinner, Alert, Badge, Button, EmptyState } from '../../components/ui/index'
import { callbacksApi } from '../../api/index'
import { fmt } from '../../utils/index'
import {
  CALLBACK_STATUS_META, CALLBACK_FILTERS, nextCallbackActions, preferredTimeLabel, phoneSourceLabel, pendingCount,
} from '../../utils/callbacks'

/** One request — stacked on phones, a row on wider screens */
function CallbackRow({ callback, onStatus, busy }) {
  const meta = CALLBACK_STATUS_META[callback.status] || CALLBACK_STATUS_META.PENDING
  return (
    <li className="py-3 flex flex-col md:flex-row md:items-start gap-2 md:gap-4" style={{ borderBottom: '0.5px solid var(--mp-card-border)' }}>
      <div className="md:w-56 shrink-0 min-w-0">
        <p className="text-sm font-medium truncate" style={{ color: 'var(--mp-text)' }}>{callback.callerName || '—'}</p>
        <a className="text-sm" style={{ color: 'var(--mp-accent)' }} href={callback.callbackPhone ? `tel:${callback.callbackPhone}` : undefined}>{fmt.phone(callback.callbackPhone)}</a>
        <p className="text-[11px]" style={{ color: 'var(--mp-text)', opacity: 0.55 }}>{phoneSourceLabel(callback.callbackPhoneSource)}</p>
      </div>
      <div className="flex-1 min-w-0 text-sm" style={{ color: 'var(--mp-text)' }}>
        <p className="break-words">{callback.reason || '—'}</p>
        <p className="text-[11px] mt-1" style={{ opacity: 0.6 }}>
          Preferred time: {preferredTimeLabel(callback.preferredCallbackTime)} · Requested {fmt.datetime(callback.createdAt)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 md:justify-end md:w-72">
        <Badge color={meta.color}>{meta.label}</Badge>
        {nextCallbackActions(callback.status).map((a) => (
          <Button key={a.status} size="sm" variant="secondary" loading={busy} onClick={() => onStatus(callback.id, a.status)}>{a.label}</Button>
        ))}
      </div>
    </li>
  )
}

export default function CallbacksPage() {
  const qc = useQueryClient()
  const [filter, setFilter] = useState('')
  const query = useQuery({
    queryKey: ['callbacks', filter],
    queryFn: () => callbacksApi.list({ status: filter }).then((r) => r.data.callbacks || []),
  })
  const mutation = useMutation({
    mutationFn: ({ id, status }) => callbacksApi.updateStatus(id, status),
    onSuccess: () => { toast.success('Callback updated'); qc.invalidateQueries({ queryKey: ['callbacks'] }) },
    onError: (e) => toast.error(e.response?.data?.error || 'Update failed'),
  })
  const callbacks = query.data || []

  return (
    <DashboardLayout title="Callback requests" subtitle="Callers who asked your AI receptionist for a call back from your team">
      <div className="flex flex-wrap gap-2 mb-5">
        {CALLBACK_FILTERS.map((f) => (
          <Button key={f.key || 'all'} size="sm" variant={filter === f.key ? 'primary' : 'secondary'} onClick={() => setFilter(f.key)}>{f.label}</Button>
        ))}
      </div>
      {query.isLoading ? (
        <div className="flex justify-center py-20"><Spinner /></div>
      ) : query.isError ? (
        <Card>
          <Alert type="error">{query.error?.response?.data?.error || 'Callback requests could not be loaded.'}</Alert>
          <Button className="mt-4" variant="secondary" onClick={() => query.refetch()} loading={query.isFetching}><RefreshCw className="w-4 h-4" /> Try again</Button>
        </Card>
      ) : !callbacks.length ? (
        <Card>
          <EmptyState icon="📞" title="No callback requests" description="When a caller asks your AI receptionist for a call back, it appears here." />
        </Card>
      ) : (
        <Card>
          <div className="flex items-center gap-2 mb-2">
            <PhoneOutgoing className="w-4 h-4" style={{ color: 'var(--mp-accent)' }} />
            <p className="text-xs" style={{ color: 'var(--mp-text)', opacity: 0.7 }}>
              {pendingCount(callbacks)} waiting for a call back. Recording a request does not call the customer — your team does.
            </p>
          </div>
          <ul>
            {callbacks.map((c) => (
              <CallbackRow key={c.id} callback={c} busy={mutation.isPending} onStatus={(id, status) => mutation.mutate({ id, status })} />
            ))}
          </ul>
        </Card>
      )}
    </DashboardLayout>
  )
}
