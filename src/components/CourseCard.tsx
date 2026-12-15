'use client';
import React, { useState, useCallback, useEffect } from 'react';
import { Clock, DollarSign, Users, Calendar } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { formatPrice } from '@/lib/utils';
import { getFallbackImage } from '@/lib/imageUtils';
import type { Course, Locale } from '@/types';
import { isCourseBookable } from '@/lib/courseStatus';
import CourseDetailModal from './CourseDetailModal';
import BookingModal from './BookingModal';
import styles from './CourseCard.module.css';

interface CourseCardProps {
  course: Course;
  region?: string;
}

const BOOK_LABEL: Record<Locale, string> = { ko: '예약하기', en: 'Book now', ja: '予約する', zh: '立即预约' };
const DETAIL_LABEL: Record<Locale, string> = { ko: '상세보기', en: 'View Details', ja: '詳細を見る', zh: '查看详情' };

export default function CourseCard({ course, region }: CourseCardProps) {
  const { locale, t } = useLanguage();
  const [showModal, setShowModal] = useState(false);
  const [showBooking, setShowBooking] = useState(false);
  const canBook = isCourseBookable(course);

  // Back from signing in ("?book=<course id>"): open the booking form again, if the class still takes bookings
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!canBook || url.searchParams.get('book') !== course.id) return;
    const timer = setTimeout(() => {
      url.searchParams.delete('book');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      setShowBooking(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [course.id, canBook]);

  const handleViewDetails = () => {
    setShowModal(true);
  };

  const isDescEmpty = (d: any) => {
    if (!d) return true;
    if (typeof d === 'string') return !d.trim();
    return !d.intro?.trim() && !d.curriculum?.trim() && !d.included?.trim() && !d.precautions?.trim();
  };

  const getIntroText = () => {
    if (!course.description) return '';
    let parsedDesc = course.description;
    if (typeof course.description === 'string') {
      try {
        parsedDesc = JSON.parse(course.description);
      } catch (e) {
        return course.description;
      }
    }
    
    let desc = (parsedDesc as any)[locale];
    if (isDescEmpty(desc)) desc = (parsedDesc as any).ko;
    if (isDescEmpty(desc)) desc = (parsedDesc as any).en;
    if (isDescEmpty(desc)) desc = parsedDesc;
    
    if (isDescEmpty(desc)) return '';
    if (typeof desc === 'string') return desc;
    
    return desc.intro?.trim() || '';
  };
  const introText = getIntroText();

  const statusColor = course.status === 'open'
    ? { bg: 'var(--color-success-light)', color: 'var(--color-success)' }
    : course.status === 'closed'
    ? { bg: 'var(--color-danger-light)', color: 'var(--color-danger)' }
    : { bg: 'var(--color-warning-light)', color: 'var(--color-warning)' };

  return (
    <div className={styles.card}>
      <div style={{ position: 'relative', width: '100%', height: '160px', overflow: 'hidden', borderTopLeftRadius: 'var(--radius-lg)', borderTopRightRadius: 'var(--radius-lg)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img 
          src={course.imageUrl || getFallbackImage(course.title[locale] || course.title.en || course.title.ko)} 
          alt={course.title[locale] || course.title.en || course.title.ko} 
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          onError={(e) => { 
            e.currentTarget.onerror = null; 
            e.currentTarget.src = getFallbackImage('default'); 
          }}
        />
      </div>
      
      <div className={styles.cardHeader} style={{ paddingTop: 'var(--space-4)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <h4 className={styles.courseTitle} style={{ margin: 0 }}>{course.title[locale] || course.title.ko || course.title.en}</h4>
          <span
            className={styles.statusBadge}
            style={{ background: statusColor.bg, color: statusColor.color, flexShrink: 0, marginLeft: 'var(--space-2)' }}
          >
            {course.status}
          </span>
        </div>
      </div>
      
      {introText && (
        <p style={{ 
          color: 'var(--color-text-secondary)', 
          fontSize: 'var(--font-size-sm)', 
          marginTop: '0',
          marginBottom: 'var(--space-3)',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          lineHeight: 1.5
        }}>
          {introText}
        </p>
      )}

      <div className={styles.courseInfo}>
        <div className={styles.infoItem}>
          <DollarSign size={14} className={styles.infoIcon} />
          {formatPrice(course.price, region)}
        </div>
        <div className={styles.infoItem}>
          <Clock size={14} className={styles.infoIcon} />
          {course.duration}
        </div>
        <div className={styles.infoItem}>
          <Users size={14} className={styles.infoIcon} />
          {course.maxParticipants} {t('booking.people')}
        </div>
        <div className={styles.infoItem}>
          <Calendar size={14} className={styles.infoIcon} />
          {course.startDate.split('T')[0]} {course.endDate ? `~ ${course.endDate.split('T')[0]}` : ''}
        </div>
      </div>

      <div className={styles.cardFooter}>
        <span className={`${styles.spots}`}>
          {t('workshop.spots_left').replace('spots left', '')} {course.maxParticipants}명 정원
        </span>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {canBook ? (
            <>
              <button
                type="button"
                onClick={handleViewDetails}
                style={{ background: 'none', border: 'none', padding: '6px 4px', cursor: 'pointer', fontSize: 'var(--font-size-sm)', color: 'var(--color-text-secondary)', textDecoration: 'underline' }}
              >
                {DETAIL_LABEL[locale] || DETAIL_LABEL.en}
              </button>
              <button className={`${styles.applyBtn}`} onClick={() => setShowBooking(true)}>
                {BOOK_LABEL[locale] || BOOK_LABEL.en}
              </button>
            </>
          ) : (
            <button className={`${styles.applyBtn}`} onClick={handleViewDetails}>
              {DETAIL_LABEL[locale] || DETAIL_LABEL.en}
            </button>
          )}
        </div>
      </div>

      {showModal && (
        <CourseDetailModal 
          course={course} 
          onClose={() => setShowModal(false)} 
        />
      )}

      {showBooking && <BookingModal course={course} onClose={() => setShowBooking(false)} />}
    </div>
  );
}
