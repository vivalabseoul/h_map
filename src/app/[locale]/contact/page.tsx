'use client';
import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from '@/components/LocalizedLink';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { createInquiry, getWorkshopBySlug } from '@/lib/database';
import { supabase } from '@/lib/supabase';
import { trackEvent } from '@/lib/analytics';
import {
  PARTY_MAX,
  PARTY_MIN,
  REQUEST_LANGUAGES,
  todayInKorea,
  validateWorkshopRequest,
  type RequestErrorCode,
} from '@/lib/workshopRequest';
import type { InquiryCategory, Locale } from '@/types';

const CATEGORIES: InquiryCategory[] = ['booking', 'creation', 'registration', 'studio', 'claim', 'other'];

const DEFAULT_LANGUAGE: Record<Locale, (typeof REQUEST_LANGUAGES)[number]> = {
  en: 'English',
  ja: '日本語',
  zh: '中文',
  ko: '한국어',
};

/** The day after today in Korea (YYYY-MM-DD): the earliest date a class can be requested for */
function tomorrow(): string {
  const [y, m, d] = todayInKorea().split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

const fieldError = (text: string | undefined) =>
  text ? <div style={{ color: 'var(--color-error, #c0392b)', fontSize: '0.82rem', marginTop: '4px' }}>{text}</div> : null;

function ContactForm() {
  const { user } = useAuth();
  const { locale, t } = useLanguage();
  const params = useSearchParams();
  const studioParam = (params.get('studio') || '').trim();
  const wantsRequest = params.get('type') === 'workshop_request' && studioParam !== '';

  // A studio from the link: found -> a class request form; not found -> an ordinary inquiry (the link is ignored)
  const [studio, setStudio] = useState<{ slug: string; name: string } | null>(null);
  const [studioChecked, setStudioChecked] = useState(!wantsRequest);

  useEffect(() => {
    if (!wantsRequest) return;
    let alive = true;
    getWorkshopBySlug(studioParam)
      .then((w) => {
        if (!alive) return;
        setStudio(w && !w.isPrivate ? { slug: w.slug || w.id, name: w.name[locale] || w.name.ko || w.name.en || studioParam } : null);
        setStudioChecked(true);
      })
      .catch(() => {
        if (!alive) return;
        setStudio(null);
        setStudioChecked(true);
      });
    return () => {
      alive = false;
    };
  }, [wantsRequest, studioParam, locale]);

  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState('');

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<InquiryCategory>('booking');
  const [content, setContent] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');

  // class request fields
  const [date1, setDate1] = useState('');
  const [date2, setDate2] = useState('');
  const [party, setParty] = useState('2');
  const [language, setLanguage] = useState<string>(DEFAULT_LANGUAGE[locale] || 'English');
  const [message, setMessage] = useState('');
  const [trap, setTrap] = useState(''); // honeypot: people never see this field
  const [errors, setErrors] = useState<Partial<Record<string, RequestErrorCode>>>({});

  useEffect(() => {
    if (user?.email) setEmail(user.email);
    if (user?.displayName) setName(user.displayName);
  }, [user?.email, user?.displayName]);

  const minDate = useMemo(() => tomorrow(), []);
  const err = (field: string) => (errors[field] ? t(`contact_form.err_${errors[field]}`) : undefined);

  const handleGeneralSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFormError('');
    try {
      // 1. Save so the team can reply from the admin page
      await createInquiry({
        userId: user?.id || 'guest',
        userName: name || user?.displayName || user?.email?.split('@')[0] || email.split('@')[0] || 'Guest',
        userEmail: email,
        title,
        category,
        content,
      });

      // 2. Open the mail app as before
      const subject = encodeURIComponent(`[${t(`contact_form.cat_${category}`)}] ${title}`);
      const body = encodeURIComponent(content);
      window.location.href = `mailto:lunantshop@gmail.com?subject=${subject}&body=${body}`;

      alert(t('contact_form.sent'));
      setTitle('');
      setContent('');
      setCategory('booking');
    } catch (e2) {
      console.error(e2);
      setFormError(t('contact_form.err_send'));
    } finally {
      setLoading(false);
    }
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studio) return;
    setFormError('');

    // Same checks as the server, to show mistakes before sending
    const check = validateWorkshopRequest({
      name,
      email,
      studioSlug: studio.slug,
      preferredDate1: date1,
      preferredDate2: date2,
      partySize: party,
      language,
      message,
    });
    if (!check.ok) {
      setErrors({
        name: check.errors.name,
        email: check.errors.email,
        date1: check.errors.date1,
        date2: check.errors.date2,
        party: check.errors.party,
        language: check.errors.language,
        message: check.errors.message,
      });
      setFormError(check.errors.studio ? t(`contact_form.err_${check.errors.studio}`) : '');
      return;
    }
    setErrors({});

    setLoading(true);
    try {
      const session = supabase ? (await supabase.auth.getSession()).data.session : null;
      const res = await fetch('/api/workshop-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          name,
          email,
          studioSlug: studio.slug,
          preferredDate1: date1,
          preferredDate2: date2,
          partySize: Number(party),
          language,
          message,
          website: trap,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        trackEvent('request_submit', { studio_slug: studio.slug, lang: locale, party_size: Number(party) });
        setDone(true);
        return;
      }
      if (data.error === 'validation' && data.errors) {
        const e3 = data.errors as Record<string, RequestErrorCode>;
        setErrors({ name: e3.name, email: e3.email, date1: e3.date1, date2: e3.date2, party: e3.party, language: e3.language, message: e3.message });
        setFormError(e3.studio ? t(`contact_form.err_${e3.studio}`) : '');
      } else if (data.error === 'rate_limited') {
        setFormError(t('contact_form.err_rate_limited'));
      } else {
        setFormError(t('contact_form.err_save_failed'));
      }
    } catch (e4) {
      console.error(e4);
      setFormError(t('contact_form.err_save_failed'));
    } finally {
      setLoading(false);
    }
  };

  const group = (extra?: React.CSSProperties): React.CSSProperties => ({ marginBottom: 'var(--space-4)', ...extra });

  // Waiting to learn whether the studio in the link exists
  if (!studioChecked) {
    return (
      <div className="card" style={{ maxWidth: '600px', margin: '0 auto', minHeight: '240px' }} aria-busy="true" />
    );
  }

  if (studio && done) {
    return (
      <div className="card" style={{ maxWidth: '600px', margin: '0 auto', textAlign: 'center' }}>
        <h1 style={{ marginBottom: 'var(--space-2)' }}>{t('contact_form.success_title')}</h1>
        <p style={{ color: 'var(--color-text-secondary)', marginBottom: 'var(--space-6)' }}>{t('contact_form.success_desc')}</p>
        <Link href="/" className="btn btn-primary btn-lg">{t('contact_form.back_home')}</Link>
      </div>
    );
  }

  if (studio) {
    return (
      <div className="card" style={{ maxWidth: '600px', margin: '0 auto' }}>
        <h1 style={{ marginBottom: 'var(--space-2)' }}>{t('contact_form.request_title')}</h1>
        <p style={{ color: 'var(--color-text-secondary)', marginBottom: 'var(--space-6)' }}>{t('contact_form.request_intro')}</p>

        <form onSubmit={handleRequestSubmit} noValidate>
          <div className="form-group" style={group()}>
            <label className="form-label" htmlFor="wr-studio">{t('contact_form.studio')}</label>
            <input id="wr-studio" type="text" className="form-input" value={studio.name} readOnly style={{ background: 'var(--color-bg-alt)' }} />
          </div>

          <div className="form-group" style={group()}>
            <label className="form-label" htmlFor="wr-name">{t('contact_form.name')}</label>
            <input id="wr-name" type="text" className="form-input" placeholder={t('contact_form.name_ph')} value={name} onChange={(e) => setName(e.target.value)} />
            {fieldError(err('name'))}
          </div>

          <div className="form-group" style={group()}>
            <label className="form-label" htmlFor="wr-email">{t('contact_form.email')}</label>
            <input id="wr-email" type="email" className="form-input" placeholder={t('contact_form.email_ph')} value={email} onChange={(e) => setEmail(e.target.value)} />
            {fieldError(err('email'))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <div className="form-group" style={group()}>
              <label className="form-label" htmlFor="wr-date1">{t('contact_form.date1')}</label>
              <input id="wr-date1" type="date" className="form-input" min={minDate} value={date1} onChange={(e) => setDate1(e.target.value)} />
              {fieldError(err('date1'))}
            </div>
            <div className="form-group" style={group()}>
              <label className="form-label" htmlFor="wr-date2">{t('contact_form.date2')}</label>
              <input id="wr-date2" type="date" className="form-input" min={minDate} value={date2} onChange={(e) => setDate2(e.target.value)} />
              {fieldError(err('date2'))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <div className="form-group" style={group()}>
              <label className="form-label" htmlFor="wr-party">{t('contact_form.party')}</label>
              <input id="wr-party" type="number" inputMode="numeric" className="form-input" min={PARTY_MIN} max={PARTY_MAX} step={1} value={party} onChange={(e) => setParty(e.target.value)} />
              {fieldError(err('party'))}
            </div>
            <div className="form-group" style={group()}>
              <label className="form-label" htmlFor="wr-language">{t('contact_form.language')}</label>
              <select id="wr-language" className="form-select" value={language} onChange={(e) => setLanguage(e.target.value)}>
                {REQUEST_LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
              {fieldError(err('language'))}
            </div>
          </div>

          <div className="form-group" style={group({ marginBottom: 'var(--space-6)' })}>
            <label className="form-label" htmlFor="wr-message">{t('contact_form.message_optional')}</label>
            <textarea id="wr-message" className="form-input form-textarea" placeholder={t('contact_form.message_ph')} style={{ minHeight: '110px' }} value={message} onChange={(e) => setMessage(e.target.value)} />
            {fieldError(err('message'))}
          </div>

          {/* Honeypot: hidden from people and from screen readers; a bot that fills it is ignored */}
          <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }}>
            <label>
              Website
              <input type="text" name="website" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
            </label>
          </div>

          {formError && <div role="alert" style={{ color: 'var(--color-error, #c0392b)', marginBottom: 'var(--space-3)' }}>{formError}</div>}

          <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%' }} disabled={loading}>
            {loading ? t('contact_form.submitting') : t('contact_form.request_submit')}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="card" style={{ maxWidth: '600px', margin: '0 auto' }}>
      <h1 style={{ marginBottom: 'var(--space-2)' }}>{t('contact_form.title')}</h1>
      <p style={{ color: 'var(--color-text-secondary)', marginBottom: 'var(--space-6)' }}>{t('contact_form.intro')}</p>

      <form onSubmit={handleGeneralSubmit}>
        <div className="form-group" style={group()}>
          <label className="form-label">{t('contact_form.name')}</label>
          <input type="text" className="form-input" placeholder={t('contact_form.name_ph')} value={name} onChange={(e) => setName(e.target.value)} required />
        </div>

        <div className="form-group" style={group()}>
          <label className="form-label">{t('contact_form.email')}</label>
          <input type="email" className="form-input" placeholder={t('contact_form.email_ph')} value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>

        <div className="form-group" style={group()}>
          <label className="form-label">{t('contact_form.category')}</label>
          <select className="form-select" value={category} onChange={(e) => setCategory(e.target.value as InquiryCategory)}>
            {CATEGORIES.map((key) => (
              <option key={key} value={key}>{t(`contact_form.cat_${key}`)}</option>
            ))}
          </select>
        </div>

        <div className="form-group" style={group()}>
          <label className="form-label">{t('contact_form.subject')}</label>
          <input type="text" className="form-input" placeholder={t('contact_form.subject_ph')} value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>

        <div className="form-group" style={group({ marginBottom: 'var(--space-6)' })}>
          <label className="form-label">
            {t('contact_form.content')}
            {category === 'studio' && (
              <span style={{ color: 'var(--color-primary)', fontSize: '0.85rem', marginLeft: '8px', fontWeight: 'normal' }}>
                * {t('contact_form.studio_hint')}
              </span>
            )}
          </label>
          <textarea
            className="form-input form-textarea"
            placeholder={category === 'studio' ? t('contact_form.content_ph_studio') : t('contact_form.content_ph')}
            style={{ minHeight: '150px' }}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
          />
        </div>

        {formError && <div role="alert" style={{ color: 'var(--color-error, #c0392b)', marginBottom: 'var(--space-3)' }}>{formError}</div>}

        <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%' }} disabled={loading}>
          {loading ? t('contact_form.submitting') : t('contact_form.submit')}
        </button>
      </form>
    </div>
  );
}

export default function ContactPage() {
  return (
    <main>
      <div className="page-container">
        <Suspense fallback={<div className="card" style={{ maxWidth: '600px', margin: '0 auto', minHeight: '240px' }} />}>
          <ContactForm />
        </Suspense>
      </div>
    </main>
  );
}
