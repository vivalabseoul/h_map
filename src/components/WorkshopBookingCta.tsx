'use client';
import React, { useMemo, useState } from 'react';
import Link from '@/components/LocalizedLink';
import { CalendarCheck, Clock, Users, MessageCircle } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { todayKst } from '@/lib/eventStatus';
import { formatPrice } from '@/lib/utils';
import type { Course, Locale } from '@/types';
import CourseDetailModal from './CourseDetailModal';

const TEXT: Record<Locale, {
  title: string; sub: string; book: string; more: (n: number) => string; seeAll: string;
  emptyTitle: string; emptySub: string; contact: string; people: string;
}> = {
  ko: {
    title: '이 공방에서 클래스 예약하기',
    sub: '가장 빨리 예약할 수 있는 클래스예요.',
    book: '예약하기',
    more: (n) => `다른 클래스 ${n}개 더 보기`,
    seeAll: '전체 클래스 보기',
    emptyTitle: '지금 예약 가능한 클래스가 없어요',
    emptySub: '새 클래스가 열리면 이곳에서 예약할 수 있어요. 궁금한 점은 문의해 주세요.',
    contact: '문의하기',
    people: '명',
  },
  en: {
    title: 'Book a class at this studio',
    sub: 'The earliest class you can book.',
    book: 'Book now',
    more: (n) => `See ${n} more ${n === 1 ? 'class' : 'classes'}`,
    seeAll: 'See all classes',
    emptyTitle: 'No classes are open for booking right now',
    emptySub: 'You will be able to book here once a new class opens. Feel free to reach out with questions.',
    contact: 'Contact us',
    people: ' people',
  },
  ja: {
    title: 'この工房でクラスを予約',
    sub: '最も早く予約できるクラスです。',
    book: '予約する',
    more: (n) => `ほかのクラスを${n}件見る`,
    seeAll: 'すべてのクラスを見る',
    emptyTitle: '現在予約できるクラスはありません',
    emptySub: '新しいクラスが開講したらここから予約できます。ご質問はお問い合わせください。',
    contact: 'お問い合わせ',
    people: '名',
  },
  zh: {
    title: '在这家工坊预约课程',
    sub: '最早可以预约的课程。',
    book: '立即预约',
    more: (n) => `查看另外 ${n} 个课程`,
    seeAll: '查看全部课程',
    emptyTitle: '目前没有可预约的课程',
    emptySub: '新课程开放后即可在这里预约。如有疑问请联系我们。',
    contact: '联系我们',
    people: '人',
  },
};

/** A course can be booked while it is open and its period has not ended (an empty end date means no end). */
function isBookable(course: Course, today: string): boolean {
  if (course.status !== 'open') return false;
  const end = (course.endDate || '').split('T')[0];
  return !end || end >= today;
}

/**
 * Booking entry point placed right above "good places to explore together":
 * shows the earliest bookable class with a booking button, or a contact prompt when there is none.
 */
export default function WorkshopBookingCta({ courses, region }: { courses: Course[]; region?: string }) {
  const { locale } = useLanguage();
  const [showModal, setShowModal] = useState(false);
  const text = TEXT[locale] || TEXT.en;

  const bookable = useMemo(() => {
    const today = todayKst();
    return courses
      .filter((c) => isBookable(c, today))
      .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
  }, [courses]);

  const first = bookable[0];

  const cardStyle: React.CSSProperties = {
    marginTop: 'var(--space-6)',
    padding: 'var(--space-5, 20px)',
    borderRadius: 'var(--radius-lg, 12px)',
    border: '1px solid var(--color-border)',
    background: 'var(--color-bg-alt)',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  };
  const primaryBtn: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '12px 20px',
    borderRadius: 'var(--radius-md, 8px)',
    border: 'none',
    background: PRIMARY,
    color: '#fff',
    fontWeight: 700,
    fontSize: '1rem',
    cursor: 'pointer',
    textDecoration: 'none',
  };

  if (!first) {
    return (
      <section style={cardStyle} aria-label={text.emptyTitle}>
        <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{text.emptyTitle}</h3>
        <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>{text.emptySub}</p>
        <Link href="/contact" style={{ ...primaryBtn, background: '#09518b', alignSelf: 'flex-start' }}>
          <MessageCircle size={18} /> {text.contact}
        </Link>
      </section>
    );
  }

  return (
    <section style={cardStyle} aria-label={text.title}>
      <div>
        <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{text.title}</h3>
        <p style={{ margin: '4px 0 0', color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>{text.sub}</p>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700 }}>{first.title[locale] || first.title.ko || first.title.en}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '4px', fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
            <span style={{ fontWeight: 700, color: PRIMARY }}>{formatPrice(first.price, region)}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Clock size={14} />{first.duration}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Users size={14} />{first.maxParticipants}{text.people}</span>
          </div>
        </div>
        <button type="button" style={primaryBtn} onClick={() => setShowModal(true)}>
          <CalendarCheck size={18} /> {text.book}
        </button>
      </div>

      {bookable.length > 1 && (
        <a href="#classes" style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', textDecoration: 'underline' }}>
          {text.more(bookable.length - 1)}
        </a>
      )}

      {showModal && <CourseDetailModal course={first} onClose={() => setShowModal(false)} />}
    </section>
  );
}

// Studio brand coral (same as the map markers)
const PRIMARY = '#e8603a';
