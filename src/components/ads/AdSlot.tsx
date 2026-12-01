'use client';
import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import LocalizedLink from '@/components/LocalizedLink';
import { useLanguage } from '@/context/LanguageContext';
import { AD_SLOTS, AD_SLOT_LABEL_KO, browserStorage, dismissAd, recordAdEvent, shouldRenderSlot, showEmptySlotHint, type AdSlotKey, type ResolvedAd } from '@/lib/ads';
import { useAuth } from '@/context/AuthContext';
import styles from '../DetailLayout.module.css';

type Variant = 'card' | 'nearby' | 'owner';

interface AdSlotProps {
  slotKey: AdSlotKey;
  /** Already filtered by useAds(); an empty list renders nothing at all */
  ads: ResolvedAd[];
  /**
   *  card   — its own labelled card (end of a section / page)
   *  nearby — a cell in the nearby-places grid, same size as its neighbours (use only as the first cell)
   *  owner  — small card for the studio dashboard, with a close button
   */
  variant?: Variant;
}

/** Counts an impression once, when at least half of the element is really on screen. */
function useImpression(ref: React.RefObject<HTMLElement | null>, onSeen: () => void) {
  const seen = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen.current) return;
    const fire = () => {
      if (seen.current || document.visibilityState === 'hidden') return;
      seen.current = true;
      onSeen();
    };
    if (typeof IntersectionObserver === 'undefined') {
      fire();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting && e.intersectionRatio >= 0.5)) {
          fire();
          observer.disconnect();
        }
      },
      { threshold: [0.5] },
    );
    observer.observe(el);
    return () => observer.disconnect();
    // onSeen is stable enough for one-off reporting; the ref guard makes repeats harmless
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref]);
}

function AdBody({ ad, variant }: { ad: ResolvedAd; variant: Variant }) {
  const { t } = useLanguage();
  const label = (
    <span
      title={t('ads.disclosure')}
      style={{
        display: 'inline-block',
        padding: '1px 8px',
        borderRadius: '999px',
        background: '#374151',
        color: '#fff',
        fontSize: '0.7rem',
        fontWeight: 700,
        lineHeight: 1.6,
      }}
    >
      {t('ads.label')}
    </span>
  );

  if (variant === 'nearby') {
    return (
      <>
        <div className={styles.nearbyImageArea}>
          {ad.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ad.imageUrl} alt={ad.title} className={styles.nearbyImage} loading="lazy" />
          )}
          <span className={styles.nearbyBadge} style={{ background: '#374151', color: '#fff' }} title={t('ads.disclosure')}>
            {t('ads.label')}
          </span>
        </div>
        <div className={styles.nearbyContentArea}>
          <h4 className={styles.nearbyTitle}>{ad.title}</h4>
          <div className={styles.nearbySubtitle}>{ad.advertiserName}</div>
          {ad.body && <p className={styles.nearbyDescription}>{ad.body}</p>}
        </div>
      </>
    );
  }

  const compact = variant === 'owner';
  return (
    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
      {ad.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={ad.imageUrl}
          alt=""
          loading="lazy"
          style={{ width: compact ? 48 : 72, height: compact ? 48 : 72, objectFit: 'cover', borderRadius: 'var(--radius-md, 8px)', flex: '0 0 auto' }}
        />
      )}
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
          {label}
          <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>{ad.advertiserName}</span>
        </div>
        <div style={{ fontWeight: 700, fontSize: compact ? '0.9rem' : '1rem' }}>{ad.title}</div>
        {ad.body && (
          <div
            style={{
              fontSize: '0.82rem',
              color: 'var(--color-text-secondary)',
              display: '-webkit-box',
              WebkitLineClamp: compact ? 1 : 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {ad.body}
          </div>
        )}
      </div>
    </div>
  );
}

/** How an ad looks on the site, without links or counting. Used for the preview in the admin form. */
export function AdPreview({ ad, variant }: { ad: ResolvedAd; variant: Variant }) {
  if (variant === 'nearby') {
    return (
      <div className={styles.nearbyCard} style={{ flex: 1, minWidth: 0 }}>
        <AdBody ad={ad} variant="nearby" />
      </div>
    );
  }
  return (
    <div
      style={{
        display: 'block',
        padding: variant === 'owner' ? 'var(--space-3)' : 'var(--space-4)',
        border: '1px dashed var(--color-border)',
        borderRadius: 'var(--radius-lg, 12px)',
        background: 'var(--color-bg-alt)',
      }}
    >
      <AdBody ad={ad} variant={variant} />
    </div>
  );
}

export default function AdSlot({ slotKey, ads, variant = 'card' }: AdSlotProps) {
  const { locale, t } = useLanguage();
  const { userRole } = useAuth();
  const [closed, setClosed] = useState(false);
  const ref = useRef<HTMLElement | null>(null);

  const ad = ads[0];
  const isOwnerSlot = AD_SLOTS[slotKey].audience === 'workshop_owner';

  useImpression(ref, () => {
    if (ad) recordAdEvent(ad.id, 'impression', locale);
  });

  // Visitors: nothing to show means nothing is rendered (no box, no title, no gap).
  // Admins: a dashed marker shows where the empty slot is.
  if (showEmptySlotHint(ads, userRole)) {
    return (
      <aside
        style={{
          marginTop: 'var(--space-4)',
          padding: variant === 'owner' ? 'var(--space-2) var(--space-3)' : 'var(--space-3) var(--space-4)',
          border: '2px dashed var(--color-accent)',
          borderRadius: 'var(--radius-lg, 12px)',
          background: 'var(--color-accent-light)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <span>
          <strong style={{ color: 'var(--color-accent)' }}>광고 자리</strong>
          <span style={{ marginLeft: 8, fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
            {AD_SLOT_LABEL_KO[slotKey]} · 지금 광고가 없어요
          </span>
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', fontSize: '0.78rem' }}>
          <span style={{ color: 'var(--color-text-muted)' }}>관리자에게만 보여요</span>
          <LocalizedLink href="/admin/ads" style={{ color: 'var(--color-accent)', fontWeight: 600, textDecoration: 'underline' }}>
            광고 등록하기
          </LocalizedLink>
        </span>
      </aside>
    );
  }
  if (!shouldRenderSlot(ads) || !ad || closed) return null;

  const onClick = () => recordAdEvent(ad.id, 'click', locale);

  const frame: React.CSSProperties =
    variant === 'nearby'
      ? { flex: 1, minWidth: 0 }
      : {
          display: 'block',
          marginTop: 'var(--space-4)',
          padding: variant === 'owner' ? 'var(--space-3)' : 'var(--space-4)',
          border: '1px dashed var(--color-border)',
          borderRadius: 'var(--radius-lg, 12px)',
          background: 'var(--color-bg-alt)',
          color: 'inherit',
          textDecoration: 'none',
          position: 'relative',
        };

  const content = <AdBody ad={ad} variant={variant} />;
  const className = variant === 'nearby' ? styles.nearbyCard : undefined;

  let link: React.ReactNode;
  if (!ad.href) {
    link = (
      <div className={className} style={frame}>
        {content}
      </div>
    );
  } else if (ad.external) {
    link = (
      <a href={ad.href} target="_blank" rel="sponsored noopener noreferrer" onClick={onClick} className={className} style={frame}>
        {content}
      </a>
    );
  } else {
    link = (
      <LocalizedLink href={ad.href} onClick={onClick} className={className} style={frame}>
        {content}
      </LocalizedLink>
    );
  }

  if (variant === 'nearby') {
    // The wrapper is the grid cell (it has a real box, which the impression check needs); the card fills it
    return <div ref={ref as React.RefObject<HTMLDivElement>} style={{ display: 'flex' }}>{link}</div>;
  }

  return (
    <aside ref={ref as React.RefObject<HTMLElement>} aria-label={t('ads.label')} style={{ position: 'relative' }}>
      {link}
      {isOwnerSlot && (
        <button
          type="button"
          aria-label={t('ads.close')}
          onClick={() => {
            dismissAd(browserStorage(), ad.id);
            setClosed(true);
          }}
          style={{ position: 'absolute', top: 6, right: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', padding: 4 }}
        >
          <X size={16} />
        </button>
      )}
    </aside>
  );
}
