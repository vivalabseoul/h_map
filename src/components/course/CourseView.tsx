'use client';
import React, { useEffect, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from '@/components/LocalizedLink';
import { Navigation } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { formatDistance } from '@/lib/distance';
import { PLACE_TYPE_COLORS } from '@/lib/placeTypes';
import { googleCourseUrl, googleStopUrl, naverStopUrl, orderCourse, type CourseStop } from '@/lib/courseRoute';
import { recordConnectionEvent } from '@/lib/connectionEvents';

const CourseMap = dynamic(() => import('./CourseMap'), {
  ssr: false,
  loading: () => (
    <div
      style={{
        height: 240,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--color-text-muted)',
        background: 'var(--color-bg-alt)',
        borderRadius: 'var(--radius-md, 8px)',
      }}
    >
      ...
    </div>
  ),
});

/** A stop plus what the list shows about it. */
export interface CourseStopView extends CourseStop {
  /** Page of the place, e.g. /ko/workshops/abc */
  linkUrl?: string;
  /** Short line under the name, e.g. "Open year-round" or "Bookable" */
  note?: string;
}

interface CourseViewProps {
  origin: CourseStopView;
  stops: CourseStopView[];
}

/** Numbered map + the same places as an ordered list, with links to the Google / Naver maps. */
export default function CourseView({ origin, stops }: CourseViewProps) {
  const { t, locale } = useLanguage();
  const ordered = useMemo(() => orderCourse(origin, stops), [origin, stops]);
  const allUrl = useMemo(() => googleCourseUrl(ordered), [ordered]);

  // Opening the map is reported once per visit and place (see connectionEvents.ts)
  const reported = useRef(false);
  useEffect(() => {
    if (reported.current) return;
    reported.current = true;
    recordConnectionEvent({ type: 'course_map_open', from: { kind: origin.kind, id: origin.id }, locale });
  }, [origin.kind, origin.id, locale]);

  const reportDirections = (to?: CourseStop) =>
    recordConnectionEvent({
      type: 'course_map_directions',
      from: { kind: origin.kind, id: origin.id },
      to: to ? { kind: to.kind, id: to.id } : undefined,
      locale,
    });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.8rem' }}>{t('course.subtitle')}</p>

      <CourseMap stops={ordered} />

      {allUrl && (
        <a
          href={allUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => reportDirections()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '10px 16px',
            borderRadius: 'var(--radius-md, 8px)',
            background: '#09518b',
            color: '#fff',
            fontWeight: 700,
            textDecoration: 'none',
          }}
        >
          <Navigation size={16} /> {t('course.directions_all')}
        </a>
      )}

      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {ordered.map((s) => {
          const color = PLACE_TYPE_COLORS[s.kind === 'event' ? 'event' : 'workshop'].solid;
          return (
            <li
              key={s.id}
              style={{
                display: 'flex',
                gap: '10px',
                alignItems: 'flex-start',
                padding: '10px',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-md, 8px)',
                background: 'var(--color-surface)',
              }}
            >
              <span
                style={{
                  flex: '0 0 26px',
                  height: 26,
                  borderRadius: '50%',
                  background: color,
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {s.order}
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700 }}>
                  {s.linkUrl && s.order > 1 ? (
                    <Link href={s.linkUrl} style={{ color: 'inherit' }}>
                      {s.name}
                    </Link>
                  ) : (
                    s.name
                  )}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
                  {s.order === 1 ? t('course.start') : t('course.from_previous').replace('{km}', formatDistance(s.legKm))}
                  {s.note ? ` · ${s.note}` : ''}
                </div>
                <div style={{ display: 'flex', gap: '12px', marginTop: '6px', fontSize: '0.78rem' }}>
                  <a
                    href={googleStopUrl(s)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => reportDirections(s)}
                    style={{ color: 'var(--color-text-secondary)', textDecoration: 'underline' }}
                  >
                    {t('course.directions_google')}
                  </a>
                  <a
                    href={naverStopUrl(s)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => reportDirections(s)}
                    style={{ color: 'var(--color-text-secondary)', textDecoration: 'underline' }}
                  >
                    {t('course.directions_naver')}
                  </a>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
