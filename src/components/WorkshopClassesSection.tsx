'use client';
import React from 'react';
import Link from '@/components/LocalizedLink';
import { MessageCircle } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { trackEvent } from '@/lib/analytics';
import type { Course, Locale } from '@/types';
import CourseCard from './CourseCard';
import styles from './DetailLayout.module.css';

const TEXT: Record<Locale, { title: string }> = {
  ko: { title: '수강 가능한 워크샵 & 클래스' },
  en: { title: 'Available Workshops' },
  ja: { title: '受講できるワークショップ・クラス' },
  zh: { title: '可参加的工作坊与课程' },
};

/**
 * The one place a studio page shows its classes:
 *  - with classes: a card per class, each with its own book button
 *  - without: a "request a workshop" box that leads to the contact form with the studio filled in
 *    (shown only once the classes have been loaded, so a studio with classes never flashes it)
 */
export default function WorkshopClassesSection({
  courses,
  workshopName,
  region,
  workshopSlug,
  loaded = true,
}: {
  courses: Course[];
  workshopName: Record<Locale, string>;
  region?: string;
  workshopSlug: string;
  loaded?: boolean;
}) {
  const { locale, t } = useLanguage();
  const text = TEXT[locale] || TEXT.en;

  return (
    <div id="classes" style={{ marginTop: 'var(--space-6)', marginBottom: 'var(--space-6)', scrollMarginTop: '80px' }}>
      <h3 className={styles.sectionTitle}>{text.title}</h3>

      {courses.length > 0 ? (
        <div className={styles.courseList}>
          {courses.map((course) => (
            <CourseCard key={course.id} course={{ ...course, workshopName }} region={region} />
          ))}
        </div>
      ) : !loaded ? null : (
        <div
          style={{
            padding: 'var(--space-6) var(--space-4)',
            background: 'var(--color-bg-alt)',
            borderRadius: 'var(--radius-lg, 12px)',
            textAlign: 'center',
            color: 'var(--color-text-muted)',
            border: '1px dashed var(--color-border)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="ArtFlowMap Symbol" style={{ width: '36px', height: '36px', objectFit: 'contain', opacity: 0.8 }} />
          <p style={{ margin: 0, fontWeight: 600, fontSize: '1rem', color: 'var(--color-text-secondary)' }}>{t('workshop_request.title')}</p>
          <span style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', lineHeight: 1.6 }}>{t('workshop_request.body')}</span>
          <Link
            href={`/contact?studio=${encodeURIComponent(workshopSlug)}&type=workshop_request`}
            onClick={() => trackEvent('request_click', { studio_slug: workshopSlug, lang: locale })}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              marginTop: '8px',
              padding: '10px 18px',
              borderRadius: 'var(--radius-md, 8px)',
              background: '#09518b',
              color: '#fff',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            <MessageCircle size={16} /> {t('workshop_request.button')}
          </Link>
          <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>{t('workshop_request.note1')}</span>
          <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>{t('workshop_request.note2')}</span>
        </div>
      )}
    </div>
  );
}
