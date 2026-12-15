'use client';
// Every studio's class bookings in one list, for the operators (read only: studios approve or decline them).
// The database lets admins read all bookings; other accounts only ever get their own.
import React, { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { getAllBookings } from '@/lib/database';
import type { Booking, BookingStatus } from '@/types';

const PER_PAGE = 10;

const STATUS: Record<BookingStatus, { label: string; badge: string }> = {
  pending: { label: '승인 대기', badge: 'badge-warning' },
  confirmed: { label: '확정', badge: 'badge-success' },
  rejected: { label: '거절', badge: 'badge-info' },
  cancelled: { label: '취소', badge: 'badge-info' },
};

const text = (v: Booking['courseTitle']) => v?.ko || v?.en || v?.ja || v?.zh || '-';

export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [status, setStatus] = useState<BookingStatus | 'all'>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    getAllBookings()
      .then((list) => {
        setBookings(list);
        setState('ready');
      })
      .catch((e) => {
        console.error(e);
        setState('error');
      });
  }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: bookings.length };
    for (const b of bookings) c[b.status] = (c[b.status] || 0) + 1;
    return c;
  }, [bookings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bookings.filter((b) => {
      if (status !== 'all' && b.status !== status) return false;
      if (!q) return true;
      return [text(b.workshopName), text(b.courseTitle), b.userName, b.userEmail, b.userPhone]
        .some((v) => (v || '').toLowerCase().includes(q));
    });
  }, [bookings, status, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const items = filtered.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>예약 현황</h1>
          <p>모든 공방의 클래스 신청 (보기 전용, 승인과 거절은 공방에서 합니다)</p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-3)' }}>
        {(['all', 'pending', 'confirmed', 'rejected', 'cancelled'] as const).map((key) => (
          <button
            key={key}
            type="button"
            className={`btn btn-sm ${status === key ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => { setStatus(key); setPage(1); }}
          >
            {key === 'all' ? '전체' : STATUS[key].label} ({counts[key] || 0})
          </button>
        ))}
      </div>

      <div style={{ position: 'relative', marginBottom: 'var(--space-4)' }}>
        <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
        <input
          type="text" className="form-input" style={{ paddingLeft: '36px', width: '100%' }}
          placeholder="공방, 클래스, 신청자, 이메일, 전화번호 검색"
          value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }}
        />
      </div>

      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>공방</th>
              <th>클래스</th>
              <th>신청자 (이메일)</th>
              <th>수강 일시</th>
              <th style={{ textAlign: 'center' }}>인원</th>
              <th>상태</th>
              <th>신청일</th>
            </tr>
          </thead>
          <tbody>
            {items.map((b) => (
              <tr key={b.id}>
                <td style={{ fontWeight: 600 }}>{text(b.workshopName)}</td>
                <td>{text(b.courseTitle)}</td>
                <td>
                  {b.userName || '-'}
                  <div style={{ fontWeight: 600, wordBreak: 'break-all' }}>
                    {b.userEmail ? (
                      <a href={`mailto:${b.userEmail}`} style={{ color: 'var(--color-primary)' }}>{b.userEmail}</a>
                    ) : (
                      <span style={{ color: 'var(--color-text-muted)', fontWeight: 400 }}>이메일 없음</span>
                    )}
                  </div>
                  {/* shown as plain text: the number may be a foreign one that cannot be dialled from here */}
                  {b.userPhone && <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{b.userPhone}</div>}
                </td>
                <td>{[b.selectedDate, b.selectedTime].filter(Boolean).join(' ') || '-'}</td>
                <td style={{ textAlign: 'center' }}>{b.participants}</td>
                <td>
                  <span className={`badge ${STATUS[b.status]?.badge || 'badge-info'}`}>{STATUS[b.status]?.label || b.status}</span>
                  {b.statusReason && <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>{b.statusReason}</div>}
                </td>
                <td>{new Date(b.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 'var(--space-8)' }}>
                  {state === 'loading' ? '불러오는 중...' : state === 'error' ? '예약을 불러오지 못했어요. 새로고침해 주세요.' : '해당하는 신청이 없습니다.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <nav aria-label="페이지 이동" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 'var(--space-3)', marginTop: 'var(--space-4)' }}>
          <button type="button" className="btn btn-sm btn-secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>이전</button>
          <span style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>{currentPage} / {totalPages} 페이지</span>
          <button type="button" className="btn btn-sm btn-secondary" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>다음</button>
        </nav>
      )}
    </div>
  );
}
