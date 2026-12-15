'use client';
import React, { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { getBookingsByInstructor, respondToBooking } from '@/lib/database';
import type { Booking, BookingStatus } from '@/types';

type Pick = Record<string, string> | string | undefined;
const pickText = (value: Pick, locale: string): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value[locale] || value.ko || value.en || '';
};

const REASON_MAX = 300;

const RESPOND_ERRORS: Record<string, string> = {
  NOT_ALLOWED: 'booking.err_not_allowed',
  INVALID_TRANSITION: 'booking.err_invalid_transition',
  INVALID_REASON: 'booking.err_reason_required',
  SLOT_FULL: 'booking.err_slot_full',
  BOOKING_NOT_FOUND: 'booking.err_invalid_transition',
};

export default function InstructorBookingsPage() {
  const { user } = useAuth();
  const { t, locale } = useLanguage();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  // Reject / cancel need a reason, so they go through a small dialog
  const [dialog, setDialog] = useState<{ booking: Booking; action: 'reject' | 'cancel' } | null>(null);
  const [reason, setReason] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      getBookingsByInstructor(user.id).then((data) => {
        setBookings(data);
        setLoading(false);
      });
    }
  }, [user]);

  const errorText = (err: unknown) => {
    const code = err instanceof Error ? err.message : '';
    return RESPOND_ERRORS[code] ? t(RESPOND_ERRORS[code]) : t('booking.status_change_fail');
  };

  const applyLocal = (id: string, status: BookingStatus, statusReason?: string) =>
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status, statusReason } : b)));

  const handleApprove = async (booking: Booking) => {
    if (!confirm(t('booking.confirm_status_change'))) return;
    try {
      await respondToBooking(booking.id, 'confirm');
      applyLocal(booking.id, 'confirmed');
    } catch (err) {
      console.error(err);
      alert(errorText(err));
    }
  };

  const openDialog = (booking: Booking, action: 'reject' | 'cancel') => {
    setDialog({ booking, action });
    setReason('');
    setDialogError('');
  };

  const closeDialog = () => {
    if (submitting) return;
    setDialog(null);
  };

  const submitDialog = async () => {
    if (!dialog) return;
    const text = reason.trim();
    if (dialog.action === 'reject' && text.length < 2) {
      setDialogError(t('booking.err_reason_required'));
      return;
    }
    setSubmitting(true);
    setDialogError('');
    try {
      await respondToBooking(dialog.booking.id, dialog.action, text);
      applyLocal(dialog.booking.id, dialog.action === 'reject' ? 'rejected' : 'cancelled', text || undefined);
      setDialog(null);
    } catch (err) {
      console.error(err);
      setDialogError(errorText(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 'var(--space-6)', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
        Loading bookings...
      </div>
    );
  }

  const quickReasons = [t('booking.quick_full'), t('booking.quick_unavailable'), t('booking.quick_holiday')];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--font-size-2xl)', fontWeight: 700, color: 'var(--color-brown)', marginBottom: 'var(--space-2)' }}>
            예약 관리 (Bookings)
          </h1>
          <p style={{ color: 'var(--color-text-secondary)' }}>총 {bookings.length}건의 예약이 있습니다.</p>
        </div>
      </div>

      {bookings.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">🗓️</div>
          <h3>아직 접수된 예약이 없습니다</h3>
          <p>예약이 접수되면 이곳에 표시됩니다.</p>
        </div>
      ) : (
        <div className="table-wrapper">
          <table className="table">
            <thead>
              <tr>
                <th>코스명 / 공방명</th>
                <th>예약 일정</th>
                <th>예약자 정보</th>
                <th>상태</th>
                <th>관리</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td>
                    <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                      {b.courseTitle ? pickText(b.courseTitle, locale) : `Course ID: ${b.courseId}`}
                    </div>
                    {b.workshopName && (
                      <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
                        {pickText(b.workshopName, locale)}
                      </div>
                    )}
                  </td>
                  <td>
                    <div style={{ fontSize: 'var(--font-size-sm)', fontWeight: 500 }}>{b.selectedDate.split('T')[0]}</div>
                    <div style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-secondary)' }}>{b.selectedTime}</div>
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-accent)', marginTop: '2px', fontWeight: 600 }}>
                      참여 인원: {b.participants}명
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: 'var(--font-size-sm)', fontWeight: 500 }}>{b.userName || '알 수 없음'}</div>
                    <div style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, marginTop: '2px', wordBreak: 'break-all' }}>
                      {b.userEmail ? (
                        <a href={`mailto:${b.userEmail}`} style={{ color: 'var(--color-primary)' }}>{b.userEmail}</a>
                      ) : (
                        <span style={{ color: 'var(--color-text-muted)' }}>이메일 확인 불가</span>
                      )}
                    </div>
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
                      연락처: {b.userPhone || '미기재'}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${
                      b.status === 'confirmed' ? 'badge-success' :
                      b.status === 'pending' ? 'badge-warning' :
                      'badge-danger'
                    }`}>
                      {b.status === 'confirmed' ? '예약 확정' :
                       b.status === 'pending' ? '승인 대기' :
                       b.status === 'rejected' ? '거절됨' :
                       b.status === 'cancelled' ? '취소됨' : b.status}
                    </span>
                    {b.statusReason && (
                      <div style={{ marginTop: '4px', fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)', maxWidth: '220px', whiteSpace: 'pre-wrap' }}>
                        {t('booking.reason_label')}: {b.statusReason}
                      </div>
                    )}
                  </td>
                  <td>
                    {b.status === 'pending' ? (
                      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                        <button className="btn btn-sm btn-primary" onClick={() => handleApprove(b)}>승인</button>
                        <button className="btn btn-sm btn-danger" onClick={() => openDialog(b, 'reject')}>거절</button>
                      </div>
                    ) : b.status === 'confirmed' ? (
                      <button className="btn btn-sm btn-danger" onClick={() => openDialog(b, 'cancel')}>예약 취소</button>
                    ) : b.status === 'rejected' ? (
                      <button className="btn btn-sm btn-secondary" onClick={() => handleApprove(b)}>다시 승인</button>
                    ) : (
                      <span style={{ color: 'var(--color-text-muted)' }}>-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog && (
        <div
          onClick={closeDialog}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-4)' }}
        >
          <div className="card" onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '440px', background: 'var(--color-bg)' }}>
            <h3 style={{ marginBottom: 'var(--space-1)' }}>
              {dialog.action === 'reject' ? t('booking.reject_title') : t('booking.cancel_title')}
            </h3>
            <p style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-4)' }}>
              {pickText(dialog.booking.courseTitle, locale)} · {dialog.booking.selectedDate.split('T')[0]} {dialog.booking.selectedTime} · {dialog.booking.userName || ''}
            </p>

            <label className="form-label">
              {dialog.action === 'reject' ? t('booking.reject_reason_label') : t('booking.cancel_reason_label')}
            </label>
            <textarea
              className="form-input"
              rows={4}
              maxLength={REASON_MAX}
              value={reason}
              onChange={(e) => { setReason(e.target.value); setDialogError(''); }}
              placeholder={t('booking.reject_reason_placeholder')}
              style={{ width: '100%', resize: 'vertical' }}
              autoFocus
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', margin: 'var(--space-2) 0' }}>
              {quickReasons.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => { setReason(q); setDialogError(''); }}
                >
                  {q}
                </button>
              ))}
            </div>
            <div style={{ textAlign: 'right', fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
              {reason.length}/{REASON_MAX}
            </div>

            {dialogError && (
              <div role="alert" style={{ marginTop: 'var(--space-3)', padding: 'var(--space-3)', background: 'var(--color-danger-light)', color: 'var(--color-danger)', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-sm)' }}>
                {dialogError}
              </div>
            )}

            <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-4)' }}>
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={closeDialog} disabled={submitting}>
                {t('common.close')}
              </button>
              <button className="btn btn-danger" style={{ flex: 2 }} onClick={submitDialog} disabled={submitting}>
                {submitting ? '...' : dialog.action === 'reject' ? t('booking.submit_reject') : t('booking.submit_cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
