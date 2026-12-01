'use client';
import React, { useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Navigation, Share2, MapPin, Phone, Globe, Calendar, Ticket, Map, List, Clock, Landmark, Building2 } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { incrementVendorApplicationClick } from '@/lib/database';
import { getFallbackImage } from '@/lib/imageUtils';
import type { FleaMarket } from '@/types';
import styles from './DetailLayout.module.css';
import { getEventStatus, formatEventDate } from '@/lib/eventStatus';
import EventStatusChip from '@/components/EventStatusChip';
import { NEARBY_STUDIO_RADII_KM } from '@/lib/nearby';
import { useNearbyStudiosForEvent } from '@/hooks/useNearby';
import NearbySection, { type NearbyPlace } from './NearbySection';
import { formatDistance } from '@/lib/distance';
import { PLACE_TYPE_COLORS } from '@/lib/placeTypes';

interface FleaMarketDetailClientProps {
  market: FleaMarket;
}

const ENDED_NOTICE: Record<string, string> = {
  ko: '이미 종료된 행사입니다.',
  en: 'This event has already ended.',
  ja: 'このイベントは終了しました。',
  zh: '该活动已结束。',
};

export default function FleaMarketDetailClient({ market }: FleaMarketDetailClientProps) {
  const { locale, t } = useLanguage();
  const router = useRouter();
  const { result: nearbyStudios, bookableIds } = useNearbyStudiosForEvent(market);

  const nearbySection = useMemo<{ title: string; note: string; places: NearbyPlace[] } | null>(() => {
    if (!nearbyStudios) return null;
    const isNear = nearbyStudios.radiusKm <= NEARBY_STUDIO_RADII_KM[0];
    const radiusNote = t('nearby.radius_note').replace('{km}', String(nearbyStudios.radiusKm));

    return {
      title: t(isNear ? 'nearby.title_studios_for_event' : 'nearby.title_studios_for_event_far'),
      note: isNear ? radiusNote : `${radiusNote} · ${t('nearby.far_hint').replace('{km}', String(nearbyStudios.radiusKm))}`,
      places: nearbyStudios.items.map(({ item: w, distanceKm }) => {
        // The class lookup arrives a moment after the list: show no state until it is known
        const chip = bookableIds
          ? bookableIds.has(w.id)
            ? { text: t('nearby.bookable'), bg: '#dcfce7', color: '#15803d' }
            : { text: t('nearby.class_preparing'), bg: '#f3f4f6', color: '#4b5563' }
          : undefined;
        return {
          id: w.id,
          name: w.name[locale] || w.name.ko || w.name.en || '',
          description: w.description[locale] || w.description.ko || w.description.en || '',
          subtitle: `📍 ${formatDistance(distanceKm)} · ⭐ ${w.rating} (${w.reviewCount})`,
          imageUrl: w.images && w.images.length > 0 ? w.images[0] : undefined,
          linkUrl: `/${locale}/workshops/${w.slug || w.id}`,
          badgeText: locale === 'ko' ? '공방' : 'Studio',
          badgeBg: PLACE_TYPE_COLORS.workshop.bg,
          badgeColor: PLACE_TYPE_COLORS.workshop.fg,
          chip,
        };
      }),
    };
  }, [nearbyStudios, bookableIds, locale, t]);

  const handleNavigate = useCallback(() => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${market.lat},${market.lng}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }, [market.lat, market.lng]);

  const handleNavigateNaver = useCallback(() => {
    const name = encodeURIComponent(market.name[locale] || '');
    const url = `https://map.naver.com/p/directions/-/${market.lng},${market.lat},${name}/-/transit`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }, [market.lat, market.lng, market.name, locale]);

  const handleShare = useCallback(async () => {
    const shareUrl = window.location.href;

    if (navigator.share) {
      try {
        await navigator.share({
          title: market.name[locale] || market.name.ko || market.name.en,
          text: market.description[locale] || market.description.ko || market.description.en,
          url: shareUrl,
        });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      alert(locale === 'ko' ? '링크가 클립보드에 복사되었습니다.' : 'Link copied to clipboard.');
    } catch (err) {
      console.error('Failed to copy text: ', err);
    }
  }, [market, locale]);

  return (
    <div className={styles.pageContainer} style={{ background: 'var(--color-surface)', minHeight: '100vh' }}>
      {/* Top Navigation Buttons */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
        <button 
          onClick={() => router.push(`/${locale}`)} 
          style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--color-bg-alt)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-full)', fontSize: '14px', fontWeight: 600, color: 'var(--color-text-secondary)', cursor: 'pointer', padding: '6px 14px', transition: 'all 0.2s' }}
        >
          <List size={16} /> List
        </button>
      </div>

      <div className={styles.contentGrid}>
        {/* Left Column: Images */}
        <div className={styles.leftColumn}>
          {/* Image/Poster (Show Poster or Fallback) */}
          <div style={{ width: '100%', borderRadius: 'var(--radius-md)', overflow: 'hidden', marginBottom: 'var(--space-4)', background: 'var(--color-bg-alt)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img 
              src={(market.source === 'api' && market.images?.[0]) || market.posterUrl || getFallbackImage(market.name[locale] || market.name.en || market.name.ko)} 
              alt="Poster" 
              style={{ width: '100%', maxHeight: '640px', objectFit: 'contain', display: 'block', margin: '0 auto' }} 
              onError={(e) => { 
                e.currentTarget.onerror = null; 
                e.currentTarget.src = getFallbackImage('default'); 
              }}
            />
          </div>
        </div>

        {/* Right Column: Info */}
        <div className={styles.rightColumn}>
          {/* Header */}
          <div className={styles.workshopHeader}>
            <h2 className={styles.workshopName}>{market.name[locale] || market.name.ko || market.name.en}</h2>
          </div>

      <div className={styles.ratingRow}>
        <span className={styles.categoryBadge} style={{ background: market.source === 'api' ? '#fef3c7' : 'var(--color-accent-light)', color: market.source === 'api' ? '#d97706' : 'var(--color-accent)' }}>
          {market.source === 'api' ? 'Local Festival' : 'Flea Market'}
        </span>
      </div>

      {getEventStatus(market.date) === 'ended' && (
        <div style={{ margin: '0 0 12px', padding: '10px 14px', borderRadius: 'var(--radius-md)', background: '#f3f4f6', color: '#4b5563', fontSize: '0.9rem', fontWeight: 600 }}>
          {ENDED_NOTICE[locale] || ENDED_NOTICE.en}
        </div>
      )}

      {/* Description */}
      <p className={styles.description}>{market.description[locale] || market.description.ko || market.description.en}</p>

      {/* Info Grid */}
      <div className={styles.infoGrid}>
        <div className={styles.infoItem}>
          <Calendar size={16} className={styles.infoIcon} />
          <span style={{ color: 'var(--color-accent)', fontWeight: 600 }}>{formatEventDate(market.date, locale)}</span>
          <EventStatusChip date={market.date} locale={locale} style={{ marginLeft: 8 }} />
        </div>
        <div className={`${styles.infoItem} ${styles.infoItemFull}`}>
          <MapPin size={16} className={styles.infoIcon} />
          <span>{market.address[locale] || market.address.ko || market.address.en}</span>
        </div>
        {market.venueName && (
          <div className={`${styles.infoItem} ${styles.infoItemFull}`}>
            <Landmark size={16} className={styles.infoIcon} />
            <span>장소: {market.venueName}</span>
          </div>
        )}
        {market.operatingHours && (
          <div className={styles.infoItem}>
            <Clock size={16} className={styles.infoIcon} />
            <span>운영시간: {market.operatingHours}</span>
          </div>
        )}
        {market.admissionFee && (
          <div className={styles.infoItem}>
            <Ticket size={16} className={styles.infoIcon} />
            <span>입장료: {market.admissionFee}</span>
          </div>
        )}
        {market.organizer && (
          <div className={styles.infoItem}>
            <Building2 size={16} className={styles.infoIcon} />
            <span>주최: {market.organizer}</span>
          </div>
        )}
        {market.phone && (
          <div className={styles.infoItem}>
            <Phone size={16} className={styles.infoIcon} />
            <span>{market.phone}</span>
          </div>
        )}
        {market.website && (
          <div className={styles.infoItem}>
            <Globe size={16} className={styles.infoIcon} />
            <a href={market.website} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary)' }}>정보 더 보기</a>
          </div>
        )}
        {market.instagram && (
          <div className={styles.infoItem}>
            <Globe size={16} className={styles.infoIcon} />
            <a href={market.instagram} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary)' }}>Instagram</a>
          </div>
        )}
        {market.youtube && (
          <div className={styles.infoItem}>
            <Globe size={16} className={styles.infoIcon} />
            <a href={market.youtube} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary)' }}>YouTube</a>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className={styles.actions} style={{ marginBottom: market.vendorApplicationLink ? 'var(--space-4)' : 0 }}>
        <button className={styles.navigateBtn} style={{ background: '#03c75a', color: '#fff' }} onClick={handleNavigateNaver}>
          <Navigation size={18} />
          Naver Map
        </button>
        <button className={styles.navigateBtn} onClick={handleNavigate}>
          <Navigation size={18} />
          Google Map
        </button>
        <button className={styles.shareBtn} onClick={handleShare} aria-label="Share">
          <Share2 size={18} />
        </button>
      </div>

        {/* Vendor Application */}
        {market.vendorApplicationLink && (
          <div style={{ marginTop: 'var(--space-2)' }}>
            <a 
              href={market.vendorApplicationLink} 
              target="_blank" 
              rel="noopener noreferrer"
              style={{ width: '100%', display: 'flex', justifyContent: 'center', backgroundColor: 'var(--color-brown)', color: '#ffffff', padding: '12px', borderRadius: 'var(--radius-md)', textDecoration: 'none', fontWeight: 600 }}
              onClick={() => incrementVendorApplicationClick(market.id).catch(console.error)}
            >
              Apply as a Vendor
            </a>
          </div>
        )}
        </div>
      </div>

      {/* 함께 둘러보기 좋은 곳 (Good places to explore together - Festivals prioritized first) */}
      {nearbySection && <NearbySection {...nearbySection} />}
    </div>
  );
}
