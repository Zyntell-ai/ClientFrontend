/**
 * @file        BookingsPage.jsx
 * @module      Bookings
 * @project     ClientFrontend
 * @layer       Page
 * @description Lists all business bookings with a dual-view (Time River / List), status filters, and a detail modal with status transitions.
 *
 * @updated     2026-05-29
 * @version     1.0.0
 *
 * @dependencies
 *   - React, useState
 *   - @tanstack/react-query (useQuery, useMutation, useQueryClient)
 *   - bookingsApi
 *   - DashboardLayout
 *   - UI components: Button, Badge, Modal, Select, Tabs, EmptyState, Spinner, Avatar
 *   - TimeRiver component
 *   - utils: fmt, BOOKING_STATUS_COLORS, toDate
 *   - lucide-react icons
 *   - react-hot-toast
 *   - clsx
 *
 * @sideEffects
 *   - GET /api/bookings — fetches bookings list (polled every 30 s)
 *   - PATCH /api/bookings/:id/status — updates booking status
 */

/*
 * ╔══════════════════════════════════════════╗
 * ║           SDLC LIFECYCLE STATUS          ║
 * ╠══════════════════════════════════════════╣
 * ║ Planning     : ✅ Complete               ║
 * ║ Design       : ✅ Complete               ║
 * ║ Development  : ✅ Complete               ║
 * ║ Testing      : ⚠️  Partial              ║
 * ║ Deployment   : ✅ Complete               ║
 * ║ Maintenance  : 🔄 Active                ║
 * ╚══════════════════════════════════════════╝
 */

// ─────────────────────────────────────────
// IMPORTS & DEPENDENCIES
// ─────────────────────────────────────────
// src/pages/bookings/BookingsPage.jsx
import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { bookingsApi } from '../../api/index'
import DashboardLayout from '../../components/layout/DashboardLayout'
import { Button, Badge, Modal, Select, Tabs, EmptyState, Spinner, Avatar } from '../../components/ui/index'
import TimeRiver from '../../components/ui/TimeRiver'
import { fmt, BOOKING_STATUS_COLORS, toDate, displayBookingStatus } from '../../utils/index'
import { Calendar, CheckCircle2, XCircle, List, Waves } from 'lucide-react'
import toast from 'react-hot-toast'
import { bookingNotificationRows, voiceDecisionHint, rescheduleRows } from '../../utils/bookingLifecycle'
import clsx from 'clsx'

// ─────────────────────────────────────────
// CONSTANTS & CONFIG
// ─────────────────────────────────────────

// [UI]: Tab definitions for filtering bookings by status
const STATUS_TABS = [
  { value: 'all',       label: 'All'       },
  { value: 'PENDING',   label: 'Pending'   },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'NO_SHOW',   label: 'No Show'   }, // historical bookings only — no longer set
]

// [UI]: Tab definitions for switching between Time River and List views
const VIEW_TABS = [
  { value: 'river', label: '〜 Time River' },
  { value: 'list',  label: '≡ List'        },
]

// ─────────────────────────────────────────
// CORE LOGIC / HANDLER FUNCTIONS
// ─────────────────────────────────────────

/**
 * @function    statusStyle
 * @purpose     Returns inline background, text, and border colour tokens for a given booking status
 * @param  {string} status - Booking status string (CONFIRMED, PENDING, COMPLETED, CANCELLED, NO_SHOW)
 * @returns {{ bg: string, text: string, border: string }}
 */
function statusStyle(status) {
  return {
    CONFIRMED: { bg: 'rgba(5,150,105,0.08)',   text: '#059669', border: 'rgba(5,150,105,0.20)'   },
    PENDING:   { bg: 'rgba(217,119,6,0.08)',   text: '#d97706', border: 'rgba(217,119,6,0.20)'   },
    COMPLETED: { bg: 'rgba(100,116,139,0.08)', text: '#64748b', border: 'rgba(100,116,139,0.20)' },
    CANCELLED: { bg: 'rgba(220,38,38,0.08)',   text: '#dc2626', border: 'rgba(220,38,38,0.20)'   },
    NO_SHOW:   { bg: 'rgba(100,116,139,0.08)', text: '#64748b', border: 'rgba(100,116,139,0.20)' },
  }[status] || { bg: 'var(--mp-a05)', text: 'var(--mp-text)', border: 'var(--mp-card-border)' }
}

/**
 * @function    BookingDetailModal
 * @purpose     Modal that displays full booking details and status-change actions (confirm, complete, cancel). The
 *              appointment check-in code is retired: no check-in code is entered or shown.
 * @param  {{ booking: object, open: boolean, onClose: Function }} props
 * @returns {JSX.Element|null}
 */
function BookingDetailModal({ booking, open, onClose }) {
  const qc = useQueryClient()
  // [STATE]: Optional cancellation reason captured via browser prompt
  const [cancelReason, setReason] = useState('')

  // [API CALL]: PATCH booking status (confirm / complete / cancel)
  const statusMutation = useMutation({
    mutationFn: ({ id, status, cancelReason }) => bookingsApi.updateStatus(id, { status, cancelReason }),
    onSuccess: () => { toast.success('Booking updated'); qc.invalidateQueries(['bookings']); onClose() },
    onError:   e => toast.error(e.response?.data?.error || 'Update failed'),
  })

  // [GUARD]: Render nothing if no booking is selected
  if (!booking) return null
  const status = displayBookingStatus(booking.status)
  const ss = statusStyle(status)

  return (
    <Modal open={open} onClose={onClose} title="Booking Details" size="lg">
      <div className="space-y-4">
        {/* Info grid */}
        <div className="grid grid-cols-2 gap-3">
          {[
            ['Customer',  booking.customerName],
            ['Phone',     booking.customerPhone || '—'],
            ['Service',   booking.serviceName],
            ['Staff',     booking.staffName || 'Any'],
            ['Scheduled', fmt.datetime(booking.scheduledAt)],
            ['Duration',  fmt.duration(booking.duration)],
          ].map(([label, value]) => (
            <div key={label} className="mp-card p-3">
              <p className="mp-label mb-1">{label}</p>
              <p className="text-sm font-medium" style={{ color: 'var(--mp-text)' }}>{value}</p>
            </div>
          ))}
        </div>

        {/* Status */}
        <div className="flex items-center gap-3">
          <span
            className="text-xs px-3 py-1 rounded-full font-semibold"
            style={{ background: ss.bg, color: ss.text, border: `0.5px solid ${ss.border}` }}
          >
            {status}
          </span>
          {booking.cancelReason && (
            <p className="text-xs" style={{ color: 'var(--mp-text)', opacity: 0.5 }}>Reason: {booking.cancelReason}</p>
          )}
        </div>

        {/* Phone bookings always wait for the business: what Confirm / Cancel will tell the customer */}
        {voiceDecisionHint(booking) && (
          <p className="text-xs" style={{ color: 'var(--mp-text)', opacity: 0.75 }}>{voiceDecisionHint(booking)}</p>
        )}

        {/* The customer's WhatsApp messages about this booking ("sent to WhatsApp" is not proof of delivery) */}
        {bookingNotificationRows(booking).length > 0 && (
          <div className="mp-card p-3">
            <p className="mp-label mb-2">Customer WhatsApp messages</p>
            <ul className="space-y-1">
              {bookingNotificationRows(booking).map((n) => (
                <li key={n.type} className="flex justify-between gap-3 text-xs" style={{ color: 'var(--mp-text)' }}>
                  <span>{n.label}</span><span style={{ opacity: 0.65 }}>{n.statusText}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Moved by the customer (same booking — its history is kept) */}
        {rescheduleRows(booking).length > 0 && (
          <div className="mp-card p-3">
            <p className="mp-label mb-2">Rescheduled</p>
            <ul className="space-y-1">
              {rescheduleRows(booking).map((r, i) => (
                <li key={i} className="text-xs" style={{ color: 'var(--mp-text)' }}>
                  {fmt.datetime(r.from)} → {fmt.datetime(r.to)}
                  <span style={{ opacity: 0.6 }}> · {r.channel === 'voice' ? 'by phone' : (r.channel || '—')}, {fmt.datetime(r.at)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Historical record only: bookings checked in before check-in codes were retired */}
        {booking.otpUsed && (
          <p className="text-xs" style={{ color: 'var(--mp-text)', opacity: 0.6 }}>✓ Checked in (before check-in codes were retired)</p>
        )}

        {/* Action buttons */}
        <div className="flex flex-wrap gap-2 pt-2" style={{ borderTop: '0.5px solid var(--mp-card-border)' }}>
          {/* [BUSINESS RULE]: Confirm action only available for PENDING bookings */}
          {status === 'PENDING' && (
            <Button
              onClick={() => statusMutation.mutate({ id: booking.id, status: 'CONFIRMED' })}
              loading={statusMutation.isPending}
            >
              <CheckCircle2 className="w-4 h-4" /> Confirm
            </Button>
          )}
          {/* [BUSINESS RULE]: Complete and Cancel actions only available for PENDING or CONFIRMED bookings */}
          {['PENDING', 'CONFIRMED'].includes(status) && (
            <>
              <Button
                variant="secondary"
                onClick={() => statusMutation.mutate({ id: booking.id, status: 'COMPLETED' })}
                loading={statusMutation.isPending}
              >
                Mark Completed
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  const r = prompt('Cancellation reason (optional):') || ''
                  statusMutation.mutate({ id: booking.id, status: 'CANCELLED', cancelReason: r })
                }}
                loading={statusMutation.isPending}
              >
                <XCircle className="w-4 h-4" /> Cancel
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}

// ─────────────────────────────────────────
// STATE & HOOKS
// ─────────────────────────────────────────

// ─────────────────────────────────────────
// RENDER
// ─────────────────────────────────────────

/**
 * @function    BookingsPage
 * @purpose     Main bookings page — renders a status-filtered, dual-view (Time River / List) bookings interface with an inline detail modal
 * @returns {JSX.Element}
 */
export default function BookingsPage() {
  // [STATE]: Active status filter tab value
  const [statusTab, setStatusTab] = useState('all')
  // [STATE]: Active view mode — "river" or "list"
  const [viewMode,  setViewMode]  = useState('river')
  // [STATE]: Currently selected booking for detail modal
  const [selected,  setSelected]  = useState(null)

  // [API CALL]: Fetches bookings filtered by status; auto-refreshes every 30 seconds
  const { data, isLoading } = useQuery({
    queryKey: ['bookings', statusTab],
    queryFn:  () => bookingsApi.list({ status: statusTab === 'all' ? undefined : statusTab }),
    select:   r  => r.data.bookings,
    refetchInterval: 30_000,
  })

  const bookings = data || []

  // [DATA TRANSFORM]: Convert bookings to TimeRiver items (today's bookings — all statuses including COMPLETED)
  const today = new Date()
  const todayY = today.getFullYear()
  const todayM = today.getMonth()
  const todayD = today.getDate()

  // [DATA TRANSFORM]: Filter to today's bookings and map to TimeRiver item shape
  const todayBookings = bookings
    .filter(b => {
      const d = toDate(b.scheduledAt)
      return d && d.getFullYear() === todayY && d.getMonth() === todayM && d.getDate() === todayD
    })
    .map(b => ({
      id:       b.id,
      title:    b.customerName,
      subtitle: b.serviceName,
      time:     b.scheduledAt,
      status:   displayBookingStatus(b.status),
      badge:    displayBookingStatus(b.status),
    }))

  return (
    <DashboardLayout title="Bookings" subtitle="Appointments & scheduling">
      <div className="space-y-5">

        {/* View toggle */}
        <div className="flex items-center justify-between">
          <Tabs tabs={VIEW_TABS} active={viewMode} onChange={setViewMode} />
          <Tabs tabs={STATUS_TABS} active={statusTab} onChange={setStatusTab} />
        </div>

        {/* ── Time River view ───────────────────────────── */}
        {viewMode === 'river' && (
          <div className="mp-card p-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="mp-rule-bold" style={{ width: 16 }} />
              <p className="mp-label">Today's schedule — drag to scroll, click to expand</p>
              <p className="text-xs ml-auto" style={{ color: 'var(--mp-text)', opacity: 0.35 }}>
                {todayBookings.length} bookings
              </p>
            </div>
            {isLoading ? (
              <div className="flex justify-center py-8"><Spinner /></div>
            ) : (
              <TimeRiver
                items={todayBookings}
                mode="bookings"
                emptyText="No bookings scheduled for today"
              />
            )}
          </div>
        )}

        {/* ── List view ─────────────────────────────────── */}
        {viewMode === 'list' && (
          <div className="mp-card overflow-hidden">
            {/* Section header */}
            <div
              className="px-5 py-3 flex items-center justify-between"
              style={{ borderBottom: '1px solid var(--mp-card-border)' }}
            >
              <div className="flex items-center gap-3">
                <div className="mp-rule-bold" style={{ width: 16 }} />
                <p className="mp-label">All bookings</p>
              </div>
              <p className="text-xs" style={{ color: 'var(--mp-text)', opacity: 0.35 }}>{bookings.length} total</p>
            </div>

            {isLoading ? (
              <div className="flex justify-center py-12"><Spinner size="lg" /></div>
            ) : !bookings.length ? (
              <EmptyState icon="📅" title="No bookings" description="Bookings will appear here once your bot receives them" />
            ) : (
              <table className="w-full">
                <thead>
                  <tr>
                    {['Customer', 'Service', 'Date & Time', 'Staff', 'Status', ''].map(h => (
                      <th key={h} className="mp-th">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bookings.map(b => {
                    const ss = statusStyle(displayBookingStatus(b.status))
                    return (
                      <tr key={b.id} className="mp-tr">
                        <td className="mp-td">
                          <div className="flex items-center gap-2">
                            <Avatar name={b.customerName} size="sm" />
                            <span className="font-medium text-sm" style={{ color: 'var(--mp-text)' }}>{b.customerName}</span>
                          </div>
                        </td>
                        <td className="mp-td">{b.serviceName}</td>
                        <td className="mp-td">
                          <span className="mp-serif text-sm">{fmt.datetime(b.scheduledAt)}</span>
                        </td>
                        <td className="mp-td">{b.staffName || '—'}</td>
                        <td className="mp-td">
                          <span
                            className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
                            style={{ background: ss.bg, color: ss.text, border: `0.5px solid ${ss.border}` }}
                          >
                            {displayBookingStatus(b.status)}
                          </span>
                        </td>
                        <td className="mp-td">
                          <button
                            className="text-xs px-3 py-1 rounded-md transition-all"
                            style={{ color: 'var(--mp-accent)', background: 'var(--mp-a05)', border: '0.5px solid var(--mp-card-border)' }}
                            onClick={() => setSelected(b)}
                          >
                            Details
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      <BookingDetailModal booking={selected} open={!!selected} onClose={() => setSelected(null)} />
    </DashboardLayout>
  )
}
