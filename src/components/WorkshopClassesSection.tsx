'use client';
import React from 'react';
import Link from '@/components/LocalizedLink';
import { MessageCircle } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import type { Course, Locale } from '@/types';
import CourseCard from './CourseCard';
import styles from './DetailLayout.module.css';

const TEXT: Record<Locale, { title: string; emptyTitle: string; emptySub: string; contact: string }> = {
  ko: {
    title: '수강 가능한 워크샵 & 클래스',
    emptyTitle: '워크샵 개설 준비중',
    emptySub: '곧 새로운 원데이 클래스와 워크샵이 열릴 예정입니다. 궁금한 점은 문의해 주세요.',
    contact: '문의하기',
  },
  en: {
    title: 'Available Workshops',
    emptyTitle: 'Workshops Opening Soon',
    emptySub: 'New one-day classes and workshops will be available soon. Feel free to reach out with questions.',
    contact: 'Contact us',
  },
  ja: {
    title: '受講できるワークショップ・クラス',
    emptyTitle: 'ワークショップ準備中',
    emptySub: 'まもなく新しいワンデイクラスが開講予定です。ご質問はお問い合わせください。',
    contact: 'お問い合わせ',
  },
  zh: {
    title: '可参加的工作坊与课程',
    emptyTitle: '工作坊筹备中',
    emptySub: '新的一日体验课程即将开放。如有疑问请联系我们。',
    contact: '联系我们',
  },
};

/**
 * The one place a studio page shows its classes:
 *  - with classes: a card per class, each with its own book button
 *  - without: a single "opening soon" notice with a contact button
 */
export default function WorkshopClassesSection({
  courses,
  workshopName,
  region,
}: {
  courses: Course[];
  workshopName: Record<Locale, string>;
  region?: string;
}) {
  const { locale } = useLanguage();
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
      ) : (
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
          <p style={{ margin: 0, fontWeight: 600, fontSize: '0.95rem', color: 'var(--color-text-secondary)' }}>{text.emptyTitle}</p>
          <span style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>{text.emptySub}</span>
          <Link
            href="/contact"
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
            <MessageCircle size={16} /> {text.contact}
          </Link>
        </div>
      )}
    </div>
  );
}
