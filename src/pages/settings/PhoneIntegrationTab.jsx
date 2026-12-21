/**
 * @file        PhoneIntegrationTab.jsx
 * @module      Settings → Phone Integration
 * @project     ClientFrontend
 * @layer       Page component
 * @description Keep the clinic's existing Jio/Airtel mobile number and forward busy, unanswered and unreachable calls
 *              to its Zyntell number. Every status shown here comes from the backend, which marks a condition verified
 *              only after a real test call reached the Zyntell number and the AI answered it. This page never shows a
 *              successful state on its own.
 */

import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { phoneIntegrationApi } from '../../api/index'
import { Button, Input, Select, Modal, Alert, Card, Badge, Spinner } from '../../components/ui/index'
import { CheckCircle2, XCircle, CircleDashed, PhoneForwarded, ExternalLink, Unplug } from 'lucide-react'
import toast from 'react-hot-toast'
import {
  DISCONNECT_CONFIRM_POINTS, DISCONNECT_ACK_LABEL, disconnectGuidance, canDisconnect, disconnectErrorMessage,
} from '../../utils/phoneIntegrationDisconnect'

const CONDITIONS = [
  { id: 'busy',        label: 'Busy',        help: 'When you are on another call or decline the call' },
  { id: 'noAnswer',    label: 'No answer',   help: 'When the call rings out without being answered' },
  { id: 'unreachable', label: 'Unreachable', help: 'When your phone is switched off or out of coverage' },
]

const STATUS_UI = {
  not_registered:       { label: 'Not set up',            color: 'slate'  },
  pending_verification: { label: 'Verify your number',    color: 'amber'  },
  awaiting_tests:       { label: 'Not active — test each condition', color: 'amber'  },
  partially_active:     { label: 'Partially active',      color: 'amber'  },
  active:               { label: 'Active',                color: 'green'  },
  disconnected:         { label: 'Disconnected',          color: 'slate'  },
}

const FAILURE_TEXT = {
  NO_CALL_RECEIVED: 'No call reached your Zyntell number during the test. Check that forwarding is set for this condition.',
  PROCEDURE_NOT_CONFIRMED: 'The test only counts when you call your business number (not the Zyntell number).',
  NO_DIALLED_NUMBER: 'The call details were incomplete. Please try again.',
  WRONG_EXOTEL_NUMBER: 'The call reached a different Zyntell number. Check the number you forwarded to.',
  CALL_NOT_CORRELATED: 'A call arrived, but we could not match it to your test phone. Make sure caller ID is not hidden and try again.',
  FORWARDED_FROM_OTHER_NUMBER: 'The call was forwarded from a different number than your business number.',
  AI_DID_NOT_ANSWER: 'The call was forwarded, but the AI receptionist could not take it.',
  CALL_ENDED_IMMEDIATELY: 'The call was forwarded but ended immediately.',
  AI_NOT_HEARD_BY_TESTER: 'You told us you did not hear the AI receptionist.',
}

const errMsg = (e, fallback) => e?.response?.data?.error || fallback
const fmt = (iso) => (iso ? new Date(iso).toLocaleString() : '—')

function Check({ ok, pending, label }) {
  const Icon = ok ? CheckCircle2 : pending ? CircleDashed : XCircle
  return (
    <div className="flex items-center gap-1.5 text-xs">
      <Icon className={ok ? 'w-4 h-4 text-emerald-600' : 'w-4 h-4 text-slate-400'} />
      <span className={ok ? 'text-emerald-700' : 'text-slate-500'}>{label}</span>
    </div>
  )
}

// ─── Register + OTP ───────────────────────────────────────────
function RegisterCard({ onRegistered }) {
  const [form, setForm] = useState({ existingNumber: '', operator: 'jio', devicePlatform: 'android' })
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const m = useMutation({
    mutationFn: () => phoneIntegrationApi.register(form),
    onSuccess: (r) => { toast.success(`Code sent to ${r.data.data.otp.sentTo}`); onRegistered() },
    onError: (e) => toast.error(errMsg(e, 'Could not send a verification code')),
  })
  return (
    <Card title="Connect your existing mobile number">
      <div className="space-y-4">
        <Alert type="info">
          Keep the number your patients already know. When you are busy, don't answer, or are unreachable, your operator forwards the call to your Zyntell number and the AI receptionist answers. Jio and Airtel mobile numbers only.
        </Alert>
        <Input label="Existing business mobile number" placeholder="98765 43210" value={form.existingNumber} onChange={(e) => set('existingNumber', e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Operator" value={form.operator} onChange={(e) => set('operator', e.target.value)}>
            <option value="jio">Jio</option>
            <option value="airtel">Airtel</option>
          </Select>
          <Select label="Phone" value={form.devicePlatform} onChange={(e) => set('devicePlatform', e.target.value)}>
            <option value="android">Android</option>
            <option value="ios">iPhone</option>
          </Select>
        </div>
        <Button onClick={() => m.mutate()} loading={m.isPending} disabled={!form.existingNumber.trim()}>Send verification code</Button>
        <p className="text-xs text-slate-500">We send a one-time code to this number by WhatsApp to confirm it belongs to you.</p>
      </div>
    </Card>
  )
}

function OtpCard({ integration, onDone }) {
  const [code, setCode] = useState('')
  const verify = useMutation({
    mutationFn: () => phoneIntegrationApi.verifyOtp({ otp: code.trim() }),
    onSuccess: () => { toast.success('Number verified'); onDone() },
    onError: (e) => toast.error(errMsg(e, 'Verification failed')),
  })
  const resend = useMutation({
    mutationFn: () => phoneIntegrationApi.register({
      existingNumber: integration.existingNumber.e164,
      operator: integration.existingNumber.operator,
      devicePlatform: integration.existingNumber.devicePlatform,
    }),
    onSuccess: () => { toast.success('New code sent'); onDone() },
    onError: (e) => toast.error(errMsg(e, 'Could not resend the code')),
  })
  return (
    <Card title="Verify your number">
      <div className="space-y-3">
        <p className="text-sm text-slate-600">Enter the 6-digit code sent to {integration.existingNumber.e164}.</p>
        {integration.otp && !integration.otp.pending && <Alert type="warning">This code has expired or has no attempts left. Request a new one.</Alert>}
        <Input label="Verification code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
        <div className="flex gap-2">
          <Button onClick={() => verify.mutate()} loading={verify.isPending} disabled={code.length !== 6}>Verify</Button>
          <Button variant="secondary" onClick={() => resend.mutate()} loading={resend.isPending}>Resend code</Button>
        </div>
      </div>
    </Card>
  )
}

// ─── Instructions ─────────────────────────────────────────────
function InstructionsCard({ operator, devicePlatform }) {
  const { data, isLoading } = useQuery({
    queryKey: ['phone-integration-instructions', operator, devicePlatform],
    queryFn: () => phoneIntegrationApi.instructions({ operator, devicePlatform }),
    select: (r) => r.data.data,
  })
  if (isLoading) return <Card title="Set up forwarding on your phone"><Spinner /></Card>
  if (!data) return null
  return (
    <Card title="Set up forwarding on your phone">
      <div className="space-y-4 text-sm">
        {data.forwardTo && (
          <div className="p-3 rounded-lg bg-violet-50 border border-violet-100">
            <p className="text-xs text-violet-600 font-semibold uppercase tracking-wide">Forward to your Zyntell number</p>
            {/* dial = the number exactly as it must be dialled (keeps the leading 0). Without a verified dial format the
                full +91 number is shown instead — never a shortened 10-digit form. */}
            <p className="text-lg font-semibold text-violet-800 tracking-wide">{data.forwardTo.dial || data.forwardTo.e164}</p>
            {!data.forwardTo.dial && (
              <p className="text-xs text-violet-700 mt-1">Enter it exactly as shown, including +91. If your phone does not accept it, contact Zyntell support to confirm the number before setting up forwarding.</p>
            )}
          </div>
        )}
        <ol className="list-decimal pl-5 space-y-2 text-slate-700">
          {data.steps.map((s, i) => (
            <li key={i}>
              {s.text}
              {s.source && <a href={s.source.url} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center text-xs text-violet-600 hover:underline">source <ExternalLink className="w-3 h-3 ml-0.5" /></a>}
            </li>
          ))}
        </ol>
        {data.alternatives.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Alternatively</p>
            <ul className="list-disc pl-5 space-y-1 text-slate-600">{data.alternatives.map((a, i) => <li key={i}>{a.text}</li>)}</ul>
          </div>
        )}
        {data.notes.map((n, i) => <p key={i} className="text-xs text-slate-500">{n}</p>)}
        <Alert type="warning">
          <ul className="list-disc pl-4 space-y-1">{data.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </Alert>
        <p className="text-xs text-slate-500">{data.supportFallback.summary}</p>
        <p className="text-[11px] text-slate-400">{data.disclaimer}</p>
      </div>
    </Card>
  )
}

// ─── Test flow ────────────────────────────────────────────────
function TestModal({ condition, onClose, onFinished }) {
  const [testerNumber, setTesterNumber] = useState('')
  const [started, setStarted] = useState(null)
  const [dialledExisting, setDialledExisting] = useState(false)
  const [heardAi, setHeardAi] = useState(false)
  const [result, setResult] = useState(null)

  const start = useMutation({
    mutationFn: (replaceActive) => phoneIntegrationApi.startTest({ type: condition.id, testerNumber, ...(replaceActive ? { replaceActive: true } : {}) }),
    onSuccess: (r) => setStarted(r.data.data),
    onError: (e) => {
      if (e?.response?.data?.code === 'TEST_IN_PROGRESS' && window.confirm('Another test is in progress. Cancel it and start this one?')) start.mutate(true)
      else toast.error(errMsg(e, 'Could not start the test'))
    },
  })
  const confirm = useMutation({
    mutationFn: () => phoneIntegrationApi.confirmTest({ testId: started.test.id, dialledExistingNumber: dialledExisting, heardAiReceptionist: heardAi }),
    onSuccess: (r) => { setResult(r.data.data.test); onFinished() },
    onError: (e) => toast.error(errMsg(e, 'Could not confirm the test')),
  })

  return (
    <Modal open onClose={onClose} title={`Test: forward when ${condition.label.toLowerCase()}`}>
      {!started && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">You need a second phone to call your business number. Zyntell never places calls for you.</p>
          <Input label="Number of the phone you will call from" placeholder="91234 56789" value={testerNumber} onChange={(e) => setTesterNumber(e.target.value)} />
          <Button onClick={() => start.mutate(false)} loading={start.isPending} disabled={!testerNumber.trim()}>Start test</Button>
        </div>
      )}
      {started && !result && (
        <div className="space-y-3 text-sm">
          <Alert type="info">{started.procedure.setup}</Alert>
          <ol className="list-decimal pl-5 space-y-1 text-slate-700">{started.procedure.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <p className="text-xs text-slate-500">You have {started.procedure.windowMinutes} minutes to place the call.</p>
          <label className="flex items-start gap-2"><input type="checkbox" checked={dialledExisting} onChange={(e) => setDialledExisting(e.target.checked)} /> <span>I called my business number, not the Zyntell number.</span></label>
          <label className="flex items-start gap-2"><input type="checkbox" checked={heardAi} onChange={(e) => setHeardAi(e.target.checked)} /> <span>I heard the Zyntell AI receptionist answer.</span></label>
          <p className="text-xs text-slate-500">Your answers are checked against the call Zyntell actually received. Ticking these boxes alone does not pass a test.</p>
          <Button onClick={() => confirm.mutate()} loading={confirm.isPending}>I've made the call. Check the result.</Button>
        </div>
      )}
      {result && (
        <div className="space-y-3 text-sm">
          {result.status === 'passed'
            ? <Alert type="success">Test passed. Forwarding when {condition.label.toLowerCase()} reached your Zyntell number and the AI receptionist answered.</Alert>
            : <Alert type="error">Test failed. {FAILURE_TEXT[result.failureReason] || 'Please check your forwarding settings and try again.'}</Alert>}
          {result.result && result.result.callerIdPreserved === false && <Alert type="warning">Your operator replaced the caller's number with your business number. The AI receptionist will not see who is calling.</Alert>}
          <Button onClick={onClose}>Close</Button>
        </div>
      )}
    </Modal>
  )
}

// ─── Tab ──────────────────────────────────────────────────────
export default function PhoneIntegrationTab() {
  const qc = useQueryClient()
  const [testing, setTesting] = useState(null)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [disconnectAck, setDisconnectAck] = useState(false)
  const [disconnectError, setDisconnectError] = useState(null)
  const [turnOff, setTurnOff] = useState(null)

  const { data: integration, isLoading, error } = useQuery({
    queryKey: ['phone-integration'],
    queryFn: phoneIntegrationApi.status,
    select: (r) => r.data.data,
    retry: false,
  })
  const refresh = () => qc.invalidateQueries({ queryKey: ['phone-integration'] })

  const closeDisconnect = () => { setConfirmDisconnect(false); setDisconnectAck(false); setDisconnectError(null) }
  const disconnect = useMutation({
    mutationFn: phoneIntegrationApi.disconnect,
    onSuccess: (r) => {
      closeDisconnect()
      setTurnOff(r.data.data)
      toast.success(r.data.data?.alreadyDisconnected ? 'Phone integration was already disconnected' : 'Phone integration disconnected')
      refresh()
    },
    // shown inside the dialog (it stays open) — nothing was changed, the business can retry
    onError: (e) => setDisconnectError(disconnectErrorMessage(e)),
  })

  if (isLoading) return <div className="py-10 flex justify-center"><Spinner /></div>
  if (error) {
    return error?.response?.status === 404
      ? <Alert type="info">Phone integration is not available for your account yet. Contact Zyntell support to enable it.</Alert>
      : <Alert type="error">{errMsg(error, 'Could not load your phone integration.')}</Alert>
  }

  const status = integration?.integrationStatus || 'not_registered'
  const ui = STATUS_UI[status] || STATUS_UI.not_registered
  const registered = canDisconnect(status)
  // turn-off guidance: right after disconnecting, and on every later visit while the integration stays disconnected
  // (never after a reconnection in the same session: only while the status is 'disconnected')
  const guidance = status === 'disconnected'
    ? disconnectGuidance(turnOff || integration, integration?.existingNumber?.devicePlatform || null)
    : null

  return (
    <div className="space-y-6">
      <Card title="Phone Integration" action={<Badge color={ui.color}>{ui.label}</Badge>}>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">Existing business number</p>
            <p className="font-medium text-slate-800">{registered ? integration.existingNumber.e164 : '—'}</p>
            {registered && <p className="text-xs text-slate-500 capitalize">{integration.existingNumber.operator} · {integration.existingNumber.devicePlatform === 'ios' ? 'iPhone' : 'Android'}</p>}
          </div>
          <div>
            <p className="text-xs text-slate-500">Zyntell number (Exotel)</p>
            <p className="font-medium text-slate-800">{registered ? integration.virtualNumber?.e164 : '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Last successful test</p>
            <p className="text-slate-700">{fmt(integration?.lastSuccessfulTestAt)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Caller ID passed through</p>
            <p className="text-slate-700">
              {integration?.callerId?.originalNumberPreserved === true ? 'Yes. The AI sees the real caller.'
                : integration?.callerId?.originalNumberPreserved === false ? 'No. The operator shows your business number instead.'
                : 'Not verified yet'}
            </p>
          </div>
        </div>
        {status !== 'active' && registered && integration.existingNumber.verifiedAt && (
          <Alert type="warning" className="mt-4">Not fully active. Calls are only covered for the conditions marked as verified below. Test each condition after setting up forwarding.</Alert>
        )}
        {registered && (
          <div className="mt-4 pt-4 border-t border-violet-50 flex items-center justify-between gap-4">
            <p className="text-xs text-slate-500">Stop using your existing number with Zyntell. Your Zyntell number stays assigned.</p>
            <Button variant="danger" onClick={() => setConfirmDisconnect(true)}>
              <Unplug className="w-4 h-4 mr-1.5 inline" /> Disconnect Phone Integration
            </Button>
          </div>
        )}
      </Card>

      {guidance && (
        <Card title="Switch off forwarding on your phone">
          <Alert type="warning">{guidance.warning}</Alert>
          {(guidance.operatorSteps.length > 0 || guidance.codes.length > 0) && (
            <>
              <p className="text-xs font-semibold text-slate-600 mt-4">For your operator</p>
              <ul className="list-disc pl-5 mt-1 text-sm space-y-1">
                {guidance.operatorSteps.map((t, i) => <li key={`s${i}`}>{t}</li>)}
                {guidance.codes.map((c) => <li key={c.code}>Dial <strong>{c.code}</strong> ({c.condition === 'all' ? 'all forwarding' : c.condition}){c.source?.url && <> — <a className="text-violet-600 underline" href={c.source.url} target="_blank" rel="noreferrer">source</a></>}</li>)}
              </ul>
            </>
          )}
          <p className="text-xs font-semibold text-slate-600 mt-4">On your phone</p>
          <ul className="list-disc pl-5 mt-1 text-sm space-y-1">
            {guidance.platformSteps.map((t, i) => <li key={`p${i}`}>{t}</li>)}
          </ul>
          <p className="text-xs text-slate-500 mt-3">To check: ask someone to call your existing number while you are on another call. If it still reaches your Zyntell number, forwarding is still on.</p>
        </Card>
      )}

      {!registered && <RegisterCard onRegistered={refresh} />}
      {status === 'pending_verification' && <OtpCard integration={integration} onDone={refresh} />}

      {registered && integration.existingNumber.verifiedAt && (
        <>
          <InstructionsCard operator={integration.existingNumber.operator} devicePlatform={integration.existingNumber.devicePlatform} />
          <Card title="Forwarding status">
            <div className="divide-y divide-violet-50">
              {CONDITIONS.map((c) => {
                const f = integration.forwarding[c.id]
                return (
                  <div key={c.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-800 flex items-center gap-1.5"><PhoneForwarded className="w-4 h-4 text-violet-500" /> {c.label}</p>
                      <p className="text-xs text-slate-500">{c.help}</p>
                      {f.enabled ? (
                        <div className="flex gap-4 mt-1.5">
                          <Check ok={f.verified} pending={!f.lastTestedAt} label="Forwarding verified" />
                          <Check ok={f.aiAnswerVerified} pending={!f.lastTestedAt} label="AI answered" />
                        </div>
                      ) : <p className="text-xs text-slate-400 mt-1">Not enabled</p>}
                      {f.lastResult === 'failed' && <p className="text-xs text-red-600 mt-1">{FAILURE_TEXT[f.lastFailureReason] || 'Last test failed.'}</p>}
                      {f.lastTestedAt && <p className="text-[11px] text-slate-400 mt-0.5">Last tested {fmt(f.lastTestedAt)}</p>}
                    </div>
                    {f.enabled && <Button size="sm" variant="secondary" onClick={() => setTesting(c)}>{f.lastTestedAt ? 'Test again' : 'Test'}</Button>}
                  </div>
                )
              })}
            </div>
          </Card>
        </>
      )}

      {testing && <TestModal condition={testing} onClose={() => { setTesting(null); refresh() }} onFinished={refresh} />}
      <Modal open={confirmDisconnect} onClose={closeDisconnect} title="Disconnect Phone Integration?">
        <div className="space-y-3 text-sm">
          <ul className="list-disc pl-5 space-y-2 text-slate-700">
            {DISCONNECT_CONFIRM_POINTS.map((p) => <li key={p}>{p}</li>)}
          </ul>
          <label className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-100 cursor-pointer">
            <input type="checkbox" className="mt-0.5" checked={disconnectAck} onChange={(e) => setDisconnectAck(e.target.checked)} />
            <span className="text-slate-700">{DISCONNECT_ACK_LABEL}</span>
          </label>
          {disconnectError && <Alert type="error">{disconnectError}</Alert>}
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={closeDisconnect} disabled={disconnect.isPending}>Cancel</Button>
            <Button variant="danger" onClick={() => { setDisconnectError(null); disconnect.mutate() }} loading={disconnect.isPending} disabled={!disconnectAck || disconnect.isPending}>
              Disconnect Phone Integration
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
