'use client';
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { MapPin, Calendar, Clock, X, CheckCircle2 } from 'lucide-react';
import type { Course, Workshop } from '@/types';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { useModalHistory } from '@/hooks/useModalHistory';
import { getWorkshopById, getBookedParticipants, bookCourse, saveMyLocale } from '@/lib/database';
import { saveReturnPath } from '@/lib/returnPath';
import { isValidPhone } from '@/lib/phone';
import { todayKst } from '@/lib/eventStatus';
import BookingCourseSuggestion from './course/BookingCourseSuggestion';
import BookingCompleteAd from './ads/BookingCompleteAd';
import { getKoreaRegion } from '@/lib/koreaRegions';

interface BookingModalProps {
  course: Course;
  onClose: () => void;
}

// 'YYYY-MM-DD' -> weekday (0 = Sunday) without time-zone surprises
const weekdayOf = (dateStr: string): number => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
};

const ERROR_KEYS: Record<string, string> = {
  LOGIN_REQUIRED: 'booking.err_login_required',
  ACCOUNT_DISABLED: 'booking.err_account_disabled',
  COURSE_NOT_FOUND: 'booking.err_course_not_found',
  COURSE_CLOSED: 'booking.err_course_closed',
  INVALID_INPUT: 'booking.err_invalid_input',
  DATE_NOT_AVAILABLE: 'booking.err_date_not_available',
  DAY_NOT_AVAILABLE: 'booking.err_day_not_available',
  TIME_NOT_AVAILABLE: 'booking.err_time_not_available',
  INVALID_PARTICIPANTS: 'booking.err_invalid_participants',
  ALREADY_BOOKED: 'booking.err_already_booked',
  SLOT_FULL: 'booking.err_slot_full',
};

export default function BookingModal({ course, onClose }: BookingModalProps) {
  const { t, locale } = useLanguage();
  const { user, loading: authLoading } = useAuth();

  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [participants, setParticipants] = useState(1);
  const [userPhone, setUserPhone] = useState('');
  const [typedName, setTypedName] = useState<string | null>(null);
  const [workshop, setWorkshop] = useState<Workshop | null>(null);
  const [spots, setSpots] = useState<{ key: string; available: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ status: string } | null>(null);

  const handleClose = useCallback(() => onClose(), [onClose]);

  // Leaving for another page: do a plain page load instead of closing the modal first.
  // Closing runs history.back() (the modal added a history entry), which would cancel a client-side push.
  const goTo = (path: string) => {
    window.location.assign(`/${locale}${path}`);
  };
  useModalHistory(true, handleClose);

  // Booking is for members. Remember this class, then sign in; CourseCard reopens the form on the way back.
  const goLogin = useCallback((replace: boolean) => {
    const url = new URL(window.location.href);
    url.searchParams.set('book', course.id);
    saveReturnPath(url.pathname + url.search);
    const login = `/${locale}/login`;
    if (replace) window.location.replace(login);
    else window.location.assign(login);
  }, [course.id, locale]);

  // A visitor goes straight to the login page. Someone whose login ran out while the form was open is told first.
  const [sessionExpired, setSessionExpired] = useState(false);
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (authLoading) return;
    if (user) wasSignedIn.current = true;
    else if (wasSignedIn.current) setSessionExpired(true);
    else goLogin(true);
  }, [authLoading, user, goLogin]);

  useEffect(() => {
    if (course.workshopId) getWorkshopById(course.workshopId).then(setWorkshop);
  }, [course.workshopId]);

  // The name box starts with the account name until the visitor types something else
  const userName = typedName ?? user?.displayName ?? '';

  const slotKey = selectedDate && selectedTime ? `${selectedDate}|${selectedTime}` : '';

  useEffect(() => {
    if (!slotKey) return;
    let cancelled = false;
    getBookedParticipants(course.id, selectedDate, selectedTime).then((booked) => {
      if (!cancelled) setSpots({ key: slotKey, available: Math.max(0, course.maxParticipants - booked) });
    });
    return () => { cancelled = true; };
  }, [slotKey, selectedDate, selectedTime, course.id, course.maxParticipants]);

  const loadingSpots = Boolean(slotKey) && spots?.key !== slotKey;
  const availableSpots = slotKey && spots?.key === slotKey ? spots.available : null;

  const today = todayKst();
  const startDay = course.startDate.split('T')[0];
  const minDate = startDay > today ? startDay : today;
  const maxDate = course.endDate ? course.endDate.split('T')[0] : '2099-12-31';

  const isDayValid = (dateStr: string) => {
    if (!course.availableDays || course.availableDays.length === 0) return true;
    return course.availableDays.includes(weekdayOf(dateStr));
  };

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setError('');
    setSelectedTime('');
    setParticipants(1);
    if (val && !isDayValid(val)) {
      alert(t('booking.alert_day_invalid'));
      setSelectedDate('');
      return;
    }
    setSelectedDate(val);
  };

  const handleConfirm = async () => {
    setError('');
    if (!selectedDate || !selectedTime) return setError(t('booking.alert_select_all'));
    if (!userName.trim()) return setError(t('booking.alert_name'));
    if (!userPhone.trim()) return setError(t('booking.alert_phone'));
    if (!isValidPhone(userPhone)) return setError(t('booking.err_phone'));

    setSubmitting(true);
    void saveMyLocale(locale);
    try {
      const res = await bookCourse(course.id, selectedDate, selectedTime, participants, userPhone.trim(), userName.trim());
      setResult(res);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      // An expired login reaches the database as a visitor, or with a token it refuses
      if (code === 'LOGIN_REQUIRED' || /permission denied for function|JWT/i.test(code)) {
        setSessionExpired(true);
        return;
      }
      if (!ERROR_KEYS[code]) console.error('book_course failed:', err);
      // Known failures get a friendly message; anything unexpected also shows a short reason so it can be reported
      setError(ERROR_KEYS[code] ? t(ERROR_KEYS[code]) : `${t('booking.alert_booking_error')}${code ? ` (${code.slice(0, 120)})` : ''}`);
      // The slot may have just filled up: refresh the remaining spots
      if (code === 'SLOT_FULL') {
        getBookedParticipants(course.id, selectedDate, selectedTime).then((booked) =>
          setSpots({ key: slotKey, available: Math.max(0, course.maxParticipants - booked) }),
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const daysLabel: Record<string, string[]> = {
    ko: ['일', '월', '화', '수', '목', '금', '토'],
    en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    ja: ['日', '月', '火', '水', '木', '金', '土'],
    zh: ['日', '一', '二', '三', '四', '五', '六'],
  };
  const dayNames = daysLabel[locale] || daysLabel.en;

  if (typeof document === 'undefined') return null;

  const cardStyle: React.CSSProperties = {
    width: '100%', maxWidth: '400px', background: 'var(--color-bg)', maxHeight: '90vh', overflowY: 'auto', position: 'relative',
  };

  const body = (() => {
    // ------------------------------------------------------------ done
    if (result) {
      return (
        <div style={{ textAlign: 'center', padding: 'var(--space-4) 0' }}>
          <CheckCircle2 size={48} style={{ color: 'var(--color-success, #16a34a)' }} />
          <h3 style={{ margin: 'var(--space-3) 0' }}>{t('booking.success_title')}</h3>
          <p style={{ color: 'var(--color-text-secondary)', lineHeight: 1.6, marginBottom: 'var(--space-4)' }}>
            {result.status === 'confirmed' ? t('booking.alert_booking_complete') : t('booking.alert_booking_complete_pending')}
          </p>
          {workshop && <BookingCourseSuggestion workshop={workshop} />}
          <BookingCompleteAd region={workshop ? getKoreaRegion(workshop.address)?.key ?? null : null} />
          <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
            <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>{t('common.close')}</button>
            <button className="btn btn-primary" style={{ flex: 2 }} onClick={() => goTo('/my/bookings')}>
              {t('booking.view_my_bookings')}
            </button>
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------ login needed
    if (sessionExpired || (!authLoading && !user)) {
      return (
        <div style={{ textAlign: 'center', padding: 'var(--space-6) 0' }}>
          <h3 style={{ marginBottom: 'var(--space-2)' }}>{t('booking.login_required')}</h3>
          <p style={{ color: 'var(--color-text-secondary)', marginBottom: 'var(--space-6)' }}>{t(sessionExpired ? 'booking.session_expired' : 'booking.login_required_desc')}</p>
          <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
            <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>{t('booking.cancel')}</button>
            <button className="btn btn-primary" style={{ flex: 2 }} onClick={() => goLogin(false)}>
              {t('booking.login_button')}
            </button>
          </div>
        </div>
      );
    }

    // ------------------------------------------------------------ form
    const noSpots = availableSpots !== null && availableSpots <= 0;
    return (
      <>
        {workshop && (
          <div style={{ color: 'var(--color-accent)', fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-1)' }}>
            {workshop.name[locale] || workshop.name.ko || ''}
          </div>
        )}
        <h3 style={{ marginBottom: 'var(--space-2)' }}>{course.title[locale] || course.title.ko || t('booking.title_default')}</h3>

        {workshop && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-4)' }}>
            <MapPin size={14} />
            <span>{workshop.address?.[locale] || workshop.address?.ko || ''}</span>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', background: 'var(--color-bg-alt)', padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-4)', fontSize: 'var(--font-size-sm)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <Calendar size={14} style={{ color: 'var(--color-accent)' }} />
            <strong>{t('booking.schedule')}:</strong> {startDay} {course.endDate ? `~ ${course.endDate.split('T')[0]}` : ''}
          </div>
          {course.availableDays && course.availableDays.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <Clock size={14} style={{ color: 'var(--color-accent)' }} />
              <strong>{t('booking.day')}:</strong> {course.availableDays.map((d) => dayNames[d]).join(', ')}
            </div>
          )}
          {course.availableTimes && course.availableTimes.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)' }}>
              <Clock size={14} style={{ color: 'var(--color-accent)' }} />
              <div><strong>{t('booking.time')}:</strong> {course.availableTimes.join(', ')}</div>
            </div>
          )}
        </div>

        {!course.autoApprove && (
          <div style={{ marginBottom: 'var(--space-4)', padding: 'var(--space-3)', background: 'rgba(255, 152, 0, 0.1)', color: '#ed6c02', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-sm)', whiteSpace: 'pre-line' }}>
            {t('booking.approval_info')}
          </div>
        )}

        <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
          <label className="form-label">{t('booking.date_label')}</label>
          <input type="date" className="form-input" min={minDate} max={maxDate} value={selectedDate} onChange={handleDateChange} />
        </div>

        <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
          <label className="form-label">{t('booking.time_label')}</label>
          {(!course.availableTimes || course.availableTimes.length === 0) ? (
            <input type="time" className="form-input" value={selectedTime} onChange={(e) => setSelectedTime(e.target.value)} disabled={!selectedDate} />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)' }}>
              {course.availableTimes.map((time) => (
                <button
                  key={time}
                  type="button"
                  onClick={() => { setError(''); setParticipants(1); setSelectedTime(time); }}
                  disabled={!selectedDate}
                  style={{
                    padding: 'var(--space-3)',
                    background: selectedTime === time ? 'var(--color-accent)' : 'var(--color-bg-alt)',
                    color: selectedTime === time ? 'white' : 'var(--color-text)',
                    border: 'none', borderRadius: 'var(--radius-md)', cursor: 'pointer',
                    fontWeight: selectedTime === time ? 'bold' : 'normal',
                    opacity: selectedDate ? 1 : 0.5,
                  }}
                >
                  {time}
                </button>
              ))}
            </div>
          )}
        </div>

        {selectedDate && selectedTime && (
          <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
            <label className="form-label">{t('booking.participants_label')}</label>
            {loadingSpots ? (
              <div style={{ padding: 'var(--space-2)', color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sm)' }}>{t('booking.checking_spots')}</div>
            ) : !noSpots && availableSpots !== null ? (
              <select className="form-select" value={participants} onChange={(e) => setParticipants(parseInt(e.target.value))}>
                {Array.from({ length: availableSpots }, (_, i) => i + 1).map((num) => (
                  <option key={num} value={num}>{num} {t('booking.people')}</option>
                ))}
              </select>
            ) : (
              <div style={{ padding: 'var(--space-3)', background: 'var(--color-danger-light)', color: 'var(--color-danger)', borderRadius: 'var(--radius-md)', fontWeight: 500, textAlign: 'center' }}>
                {t('booking.closed_time')}
              </div>
            )}
          </div>
        )}

        <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
          <label className="form-label">{t('booking.name_label')}</label>
          <input type="text" className="form-input" maxLength={50} placeholder={t('booking.name_placeholder')} value={userName} onChange={(e) => setTypedName(e.target.value)} />
        </div>

        <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
          <label className="form-label">{t('booking.phone_label')}</label>
          <input type="tel" className="form-input" maxLength={30} placeholder={t('booking.phone_placeholder')} value={userPhone} onChange={(e) => setUserPhone(e.target.value)} />
        </div>

        {error && (
          <div role="alert" style={{ marginBottom: 'var(--space-4)', padding: 'var(--space-3)', background: 'var(--color-danger-light)', color: 'var(--color-danger)', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-sm)' }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', gap: 'var(--space-4)' }}>
          <button className="btn btn-secondary" onClick={onClose} style={{ flex: 1 }}>{t('booking.cancel')}</button>
          <button
            className="btn btn-primary"
            onClick={handleConfirm}
            style={{ flex: 2 }}
            disabled={!selectedDate || !selectedTime || loadingSpots || submitting || noSpots}
          >
            {submitting ? '...' : t('booking.apply')}
          </button>
        </div>
      </>
    );
  })();

  return createPortal(
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-4)' }}
    >
      <div className="card" style={cardStyle} onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          style={{ position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-secondary)' }}
        >
          <X size={20} />
        </button>
        {body}
      </div>
    </div>,
    document.body,
  );
}
