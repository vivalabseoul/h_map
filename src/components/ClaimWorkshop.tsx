'use client';
import React, { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import Link from '@/components/LocalizedLink';
import type { Workshop } from '@/types';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { useModalHistory } from '@/hooks/useModalHistory';
import { createInquiry } from '@/lib/database';

/** What the team sees in the inquiry list: which studio, who asks and how to reach them. */
export function buildClaimContent(args: {
  studioId: string;
  studioName: string;
  studioUrl: string;
  requesterName: string;
  contact: string;
  message: string;
}): string {
  return [
    `공방: ${args.studioName}`,
    `공방 ID: ${args.studioId}`,
    `공방 페이지: ${args.studioUrl}`,
    `신청자: ${args.requesterName}`,
    `연락처: ${args.contact}`,
    `메시지: ${args.message || '(없음)'}`,
  ].join('\n');
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ClaimModal({ workshop, onClose }: { workshop: Workshop; onClose: () => void }) {
  const { t, locale } = useLanguage();
  const { user, loading } = useAuth();
  const [name, setName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const close = useCallback(() => onClose(), [onClose]);
  useModalHistory(true, close);

  const studioName = workshop.name[locale] || workshop.name.ko || workshop.name.en || '';

  const submit = async () => {
    setError('');
    if (!name.trim()) return setError(t('claim.err_name'));
    if (!EMAIL_RE.test(email.trim())) return setError(t('claim.err_email'));
    setSending(true);
    try {
      await createInquiry({
        userId: user?.id || 'guest',
        userName: name.trim(),
        userEmail: email.trim(),
        title: `[공방 인수 신청] ${studioName}`,
        category: 'claim',
        content: buildClaimContent({
          studioId: workshop.id,
          studioName,
          studioUrl: `${window.location.origin}/${locale}/workshops/${workshop.slug || workshop.id}`,
          requesterName: name.trim(),
          contact: [email.trim(), phone.trim()].filter(Boolean).join(' / '),
          message: message.trim(),
        }),
      });
      setDone(true);
    } catch {
      setError(t('claim.err_send'));
    } finally {
      setSending(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--space-4)' }}>
      <div className="card" onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 420, maxHeight: '90vh', overflowY: 'auto', background: 'var(--color-bg)', position: 'relative' }}>
        <button type="button" onClick={onClose} aria-label={t('common.close')} style={{ position: 'absolute', top: 12, right: 12, background: 'none', border: 'none', cursor: 'pointer' }}>
          <X size={20} />
        </button>
        {!user && !loading ? (
          // Not signed in: taking over a studio needs a verified creator account, so explain the way there
          <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
            <h3 style={{ margin: 0, paddingRight: 28 }}>{t('claim.guest_title')}</h3>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
              <strong>{studioName}</strong><br />{t('claim.guest_desc')}
            </p>
            <ol style={{ margin: 0, paddingLeft: 20, fontSize: '0.88rem', lineHeight: 1.7 }}>
              <li>{t('claim.guest_step1').replace('{role}', t('auth.role_creator'))}</li>
              <li>{t('claim.guest_step2')}</li>
              <li>{t('claim.guest_step3')}</li>
            </ol>
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <Link href="/login" className="btn btn-secondary" style={{ flex: 1, textAlign: 'center' }}>{t('claim.guest_login')}</Link>
              <Link href="/register" className="btn btn-primary" style={{ flex: 2, textAlign: 'center' }}>{t('claim.guest_signup')}</Link>
            </div>
          </div>
        ) : done ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-4) 0' }}>
            <h3 style={{ marginBottom: 8 }}>{t('claim.done_title')}</h3>
            <p style={{ color: 'var(--color-text-secondary)', lineHeight: 1.6, marginBottom: 16 }}>{t('claim.done_desc')}</p>
            <button className="btn btn-primary" onClick={onClose}>{t('common.close')}</button>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
            <h3 style={{ margin: 0 }}>{t('claim.title')}</h3>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
              <strong>{studioName}</strong><br />{t('claim.desc')}
            </p>
            {user?.role === 'member' && (
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-text-muted)', lineHeight: 1.5 }}>{t('claim.member_note')}</p>
            )}
            <div className="form-group">
              <label className="form-label" htmlFor="claim-name">{t('claim.name')}</label>
              <input id="claim-name" className="form-input" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="claim-email">{t('claim.email')}</label>
              <input id="claim-email" type="email" className="form-input" value={email} maxLength={120} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="claim-phone">{t('claim.phone')}</label>
              <input id="claim-phone" type="tel" className="form-input" value={phone} maxLength={30} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="claim-message">{t('claim.message')}</label>
              <textarea id="claim-message" className="form-input form-textarea" rows={3} value={message} maxLength={500} placeholder={t('claim.message_placeholder')} onChange={(e) => setMessage(e.target.value)} />
            </div>
            {error && <div role="alert" style={{ color: 'var(--color-danger)', fontSize: '0.85rem' }}>{error}</div>}
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose} disabled={sending}>{t('common.close')}</button>
              <button className="btn btn-primary" style={{ flex: 2 }} onClick={submit} disabled={sending}>{sending ? '...' : t('claim.submit')}</button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** A quiet line at the end of a studio page: "Is this your studio?" with a button that opens the request form. */
export default function ClaimWorkshop({ workshop }: { workshop: Workshop }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <div style={{ margin: 'var(--space-6) 0', padding: 'var(--space-3) var(--space-4)', border: '1px dashed var(--color-border)', borderRadius: 'var(--radius-lg, 12px)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
      <span style={{ fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>{t('claim.prompt')}</span>
      <button type="button" className="btn btn-sm btn-secondary" onClick={() => setOpen(true)}>{t('claim.button')}</button>
      {open && <ClaimModal workshop={workshop} onClose={() => setOpen(false)} />}
    </div>
  );
}
