'use client';
import React from 'react';
import { getEventBadge, type EventBadgeTone } from '@/lib/eventStatus';
import type { Locale } from '@/types';

const TONES: Record<EventBadgeTone, { bg: string; fg: string }> = {
  permanent: { bg: '#e1edf7', fg: '#09518b' },
  ongoing: { bg: '#dcfce7', fg: '#15803d' },
  soon: { bg: '#fee2e2', fg: '#b91c1c' },
  upcoming: { bg: '#f3f4f6', fg: '#4b5563' },
};

/** Small status chip next to an event date ("상시 운영", "진행 중", "종료 D-2", "D-5"). Renders nothing when there is none. */
export default function EventStatusChip({ date, locale, style }: { date?: string | null; locale: Locale; style?: React.CSSProperties }) {
  const badge = getEventBadge(date, locale);
  if (!badge) return null;
  const tone = TONES[badge.tone];
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '1px 8px',
        borderRadius: '999px',
        background: tone.bg,
        color: tone.fg,
        fontSize: '0.7rem',
        fontWeight: 700,
        lineHeight: 1.6,
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {badge.label}
    </span>
  );
}
