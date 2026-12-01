'use client';
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Navigation, Share2, MapPin, Phone, Globe, Star, MessageCircle, Link as LinkIcon, Map, List } from 'lucide-react';
import { FaInstagram, FaFacebook, FaYoutube } from 'react-icons/fa';
import { useLanguage } from '@/context/LanguageContext';
import { getDynamicCategories } from '@/lib/categoryUtils';
import { getFallbackImage } from '@/lib/imageUtils';
import type { Workshop, Course, AppUser } from '@/types';
import { getCoursesByWorkshop, getUserProfile, getWorkshopById, incrementWorkshopLinkClick, recordPageView } from '@/lib/database';
import { useAuth } from '@/context/AuthContext';
import { isEventVisible, formatEventDate } from '@/lib/eventStatus';
import ReviewSection from './ReviewSection';
import styles from './DetailLayout.module.css';
import WorkshopClassesSection from './WorkshopClassesSection';
import { NEARBY_EVENT_RADII_KM } from '@/lib/nearby';
import { useNearbyForStudio } from '@/hooks/useNearby';
import NearbySection, { type NearbyPlace } from './NearbySection';
import { formatDistance } from '@/lib/distance';
import { PLACE_TYPE_COLORS } from '@/lib/placeTypes';

interface WorkshopDetailClientProps {
  workshop: Workshop;
}

export default function WorkshopDetailClient({ workshop }: WorkshopDetailClientProps) {
  const { locale, t } = useLanguage();
  const router = useRouter();
  const { user, loading } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [instructor, setInstructor] = useState<AppUser | null>(null);

  const [currentRating, setCurrentRating] = useState(workshop.rating);
  const [currentReviewCount, setCurrentReviewCount] = useState(workshop.reviewCount);

  useEffect(() => {
    // Force scroll to top when navigating between workshops, with slight delay for DOM paint
    setTimeout(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }, 10);
    
    getCoursesByWorkshop(workshop.id).then(setCourses);
    getUserProfile(workshop.ownerId).then(setInstructor);
    recordPageView(`/workshops/${workshop.slug || workshop.id}`, workshop.id);
    setCurrentRating(workshop.rating);
    setCurrentReviewCount(workshop.reviewCount);
  }, [workshop]);

  if (workshop.isPrivate) {
    if (loading) {
      return <div style={{ padding: '40px', textAlign: 'center', marginTop: '100px', minHeight: '60vh' }}>권한을 확인하는 중입니다...</div>;
    }
    if (!user || (user.role !== 'super_admin' && user.role !== 'manager' && workshop.ownerId !== user.id)) {
      return (
        <div style={{ padding: '40px', textAlign: 'center', marginTop: '100px', minHeight: '60vh' }}>
          <h2>비공개된 공방입니다.</h2>
          <p style={{ color: 'var(--color-text-secondary)', marginTop: '10px' }}>관리자 또는 해당 공방의 강사만 접근할 수 있습니다.</p>
          <button 
            onClick={() => router.push(`/${locale}`)} 
            style={{ marginTop: '30px', padding: '12px 24px', borderRadius: '8px', border: 'none', background: 'var(--color-accent)', color: 'white', fontWeight: 600, cursor: 'pointer' }}
          >
            목록으로 돌아가기
          </button>
        </div>
      );
    }
  }

  const handleReviewAdded = useCallback(async () => {
    const updated = await getWorkshopById(workshop.id);
    if (updated) {
      setCurrentRating(updated.rating);
      setCurrentReviewCount(updated.reviewCount);
    }
  }, [workshop.id]);

  const visibleCourses = useMemo(() => {
    return courses.filter(c => {
      if (!c.isPrivate) return true;
      if (!user) return false;
      if (user.role === 'super_admin' || user.role === 'manager' || workshop.ownerId === user.id) return true;
      return false;
    });
  }, [courses, user, workshop.ownerId]);

  const nearby = useNearbyForStudio(workshop);

  const nearbySection = useMemo<{ title: string; note: string; places: NearbyPlace[] } | null>(() => {
    if (nearby.kind === 'none') return null;
    const radiusNote = t('nearby.radius_note').replace('{km}', String(nearby.radiusKm));

    if (nearby.kind === 'events') {
      const isNear = nearby.radiusKm <= NEARBY_EVENT_RADII_KM[0];
      return {
        title: t(isNear ? 'nearby.title_events_near' : 'nearby.title_events_far'),
        note: isNear ? radiusNote : `${radiusNote} · ${t('nearby.far_hint').replace('{km}', String(nearby.radiusKm))}`,
        places: nearby.items.map(({ item: m, distanceKm }) => ({
          id: m.id,
          name: m.name[locale] || m.name.ko || m.name.en || '',
          description: m.description[locale] || m.description.ko || m.description.en || '',
          subtitle: `📍 ${formatDistance(distanceKm)} · ${formatEventDate(m.date, locale)}`,
          imageUrl: m.posterUrl,
          linkUrl: `/${locale}/fleamarkets/${m.id}`,
          badgeText: locale === 'ko' ? '축제' : 'Festival',
          badgeBg: PLACE_TYPE_COLORS.event.bg,
          badgeColor: PLACE_TYPE_COLORS.event.fg,
        })),
      };
    }

    return {
      title: t('nearby.title_studios_for_studio'),
      note: `${radiusNote} · ${t('nearby.far_hint_studios')}`,
      places: nearby.items.map(({ item: w, distanceKm }) => ({
        id: w.id,
        name: w.name[locale] || w.name.ko || w.name.en || '',
        description: w.description[locale] || w.description.ko || w.description.en || '',
        subtitle: `📍 ${formatDistance(distanceKm)}`,
        imageUrl: w.images && w.images.length > 0 ? w.images[0] : undefined,
        linkUrl: `/${locale}/workshops/${w.slug || w.id}`,
        badgeText: locale === 'ko' ? '공방' : 'Studio',
        badgeBg: PLACE_TYPE_COLORS.workshop.bg,
        badgeColor: PLACE_TYPE_COLORS.workshop.fg,
      })),
    };
  }, [nearby, locale, t]);

  const handleNavigate = useCallback(() => {
    incrementWorkshopLinkClick(workshop.id, 'nav').catch(console.error);
    const url = `https://www.google.com/maps/dir/?api=1&destination=${workshop.lat},${workshop.lng}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }, [workshop.lat, workshop.lng, workshop.id]);

  const handleNavigateNaver = useCallback(() => {
    incrementWorkshopLinkClick(workshop.id, 'nav').catch(console.error);
    const name = encodeURIComponent(workshop.name[locale] || '');
    const url = `https://map.naver.com/p/directions/-/${workshop.lng},${workshop.lat},${name}/-/transit`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }, [workshop.lat, workshop.lng, workshop.name, locale, workshop.id]);

  const handleShare = useCallback(async () => {
    incrementWorkshopLinkClick(workshop.id, 'share').catch(console.error);
    const shareUrl = window.location.href;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: workshop.name[locale],
          text: workshop.description[locale],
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
  }, [workshop, locale]);

  const dynamicCategories = getDynamicCategories([workshop]);
  const catMeta = dynamicCategories.find((c) => c.key === workshop.category);
  const rawCatLabel = t(`filters.${workshop.category}`);
  const catLabel = rawCatLabel === `filters.${workshop.category}` ? workshop.category : rawCatLabel;

  const renderStars = (rating: number) => {
    return Array.from({ length: 5 }, (_, i) => (
      <Star
        key={i}
        size={14}
        fill={i < Math.floor(rating) ? '#e6a23c' : 'none'}
        stroke={i < Math.floor(rating) ? '#e6a23c' : '#e8e0d8'}
      />
    ));
  };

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
          {/* Main Image (Representative Photo) */}
          <div className={styles.imageCarousel}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={(workshop.images && workshop.images[0]) || getFallbackImage(workshop.category)}
              alt={`${workshop.name.ko || workshop.name.en} - main image`}
              className={styles.workshopImage}
              onError={(e) => { e.currentTarget.src = getFallbackImage('default'); }}
            />
          </div>

          {/* Studio Photos (Secondary Images) */}
          {workshop.images && workshop.images.length > 1 && (
            <div style={{ marginTop: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
              <h3 style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--color-text-primary)', marginBottom: 'var(--space-3)' }}>Studio Space</h3>
              {workshop.images.slice(1).map((img, idx) => (
                <img
                  key={idx}
                  src={img}
                  alt={`${workshop.name.ko || workshop.name.en} - studio image ${idx + 1}`}
                  className={styles.workshopImage}
                  style={{ marginBottom: 'var(--space-2)' }}
                  onError={(e) => { 
                    e.currentTarget.onerror = null; 
                    e.currentTarget.src = getFallbackImage('default'); 
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Info */}
        <div className={styles.rightColumn}>
          {/* Header */}
          <div className={styles.workshopHeader}>
            <h2 className={styles.workshopName}>{workshop.name[locale]}</h2>
          </div>

      {/* Rating & Category */}
      <div className={styles.ratingRow}>
        <div className={styles.rating}>
          <span className={styles.stars}>{renderStars(currentRating)}</span>
          <span>{currentRating}</span>
        </div>
        <span className={styles.reviewCount}>
          ({currentReviewCount} {t('workshop.reviews')})
        </span>
        <span
          className={styles.categoryBadge}
          style={{
            background: `${catMeta?.color || '#94a3b8'}20`,
            color: catMeta?.color || '#94a3b8',
          }}
        >
          {catMeta?.emoji || '🏷️'} {catLabel}
        </span>
      </div>

      {/* Instructor Profile */}
      {instructor && (
        <div className={styles.instructorProfile}>
          <div className={styles.instructorAvatar}>
            {instructor.photoURL ? (
              <img src={instructor.photoURL} alt={instructor.displayName} />
            ) : (
              <div className={styles.avatarPlaceholder}>👤</div>
            )}
          </div>
          <div className={styles.instructorInfo}>
            <div className={styles.instructorName}>{instructor.displayName}</div>
            {instructor.bio && <div className={styles.instructorBio}>{instructor.bio}</div>}
          </div>
        </div>
      )}

      {/* Tags */}
      <div className={styles.tags}>
        {workshop.tags.map((tag) => (
          <span key={tag} className={styles.tag}>
            #{t(`filters.${tag}`)}
          </span>
        ))}
      </div>

      {/* Description */}
      <p className={styles.description}>{workshop.description[locale]}</p>

      {/* Info Grid */}
      <div className={styles.infoGrid}>
        <div className={`${styles.infoItem} ${styles.infoItemFull}`}>
          <MapPin size={16} className={styles.infoIcon} />
          <span>{typeof workshop.address === 'string' ? workshop.address : workshop.address?.[locale] || workshop.address?.ko || ''}</span>
        </div>
        {workshop.phone && (
          <div className={styles.infoItem}>
            <Phone size={16} className={styles.infoIcon} />
            <span>{workshop.phone}</span>
          </div>
        )}
        {workshop.website && (
          <div className={styles.infoItem}>
            <Globe size={16} className={styles.infoIcon} />
            <a href={workshop.website} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary)', textDecoration: 'none' }} onClick={() => incrementWorkshopLinkClick(workshop.id, 'website').catch(console.error)}>
              {workshop.website.replace(/^https?:\/\//, '')}
            </a>
          </div>
        )}

        {/* SNS Links */}
        {workshop.snsLinks?.instagram && (
          <div className={styles.infoItem}>
            <FaInstagram size={16} className={styles.infoIcon} />
            <a
              href={workshop.snsLinks.instagram.startsWith('http') ? workshop.snsLinks.instagram : `https://instagram.com/${workshop.snsLinks.instagram}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--color-primary)', textDecoration: 'none' }}
              onClick={() => incrementWorkshopLinkClick(workshop.id, 'instagram').catch(console.error)}
            >
              @{workshop.snsLinks.instagram.replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/$/, '')}
            </a>
          </div>
        )}
        {workshop.snsLinks?.facebook && (
          <div className={styles.infoItem}>
            <FaFacebook size={16} className={styles.infoIcon} />
            <a href={workshop.snsLinks.facebook} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary)', textDecoration: 'none' }}>
              Facebook
            </a>
          </div>
        )}
        {workshop.snsLinks?.youtube && (
          <div className={styles.infoItem}>
            <FaYoutube size={16} className={styles.infoIcon} />
            <a
              href={workshop.snsLinks.youtube.startsWith('http') ? workshop.snsLinks.youtube : `https://youtube.com/@${workshop.snsLinks.youtube.replace(/^@/, '')}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--color-primary)', textDecoration: 'none' }}
              onClick={() => incrementWorkshopLinkClick(workshop.id, 'youtube').catch(console.error)}
            >
              @{workshop.snsLinks.youtube.replace(/^https?:\/\/(www\.)?youtube\.com\/(@)?/, '').replace(/^@/, '').replace(/\/$/, '')}
            </a>
          </div>
        )}
        {workshop.snsLinks?.blog && (
          <div className={styles.infoItem}>
            <LinkIcon size={16} className={styles.infoIcon} />
            <a href={workshop.snsLinks.blog} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary)', textDecoration: 'none' }}>
              Blog
            </a>
          </div>
        )}

        {workshop.languages && workshop.languages.length > 0 && (
          <div className={styles.infoItem}>
            <MessageCircle size={16} className={styles.infoIcon} />
            <span>{workshop.languages.join(', ')}</span>
          </div>
        )}
      </div>

          {/* Actions */}
          <div className={styles.actions}>
            {workshop.region === 'korea' ? (
              <>
                <button className={styles.navigateBtn} style={{ background: '#03c75a', color: '#fff' }} onClick={handleNavigateNaver}>
                  <Navigation size={18} />
                  Naver Map
                </button>
                <button className={styles.navigateBtn} onClick={handleNavigate}>
                  <Navigation size={18} />
                  Google Map
                </button>
              </>
            ) : (
              <button className={styles.navigateBtn} onClick={handleNavigate}>
                <Navigation size={18} />
                {t('workshop.navigate')}
              </button>
            )}
            <button className={styles.shareBtn} onClick={handleShare} aria-label="Share">
              <Share2 size={18} />
            </button>
          </div>

          {/* Classes + booking (one section, above the reviews) */}
          <WorkshopClassesSection courses={visibleCourses} workshopName={workshop.name} region={workshop.region} />

          {/* Reviews */}
          <ReviewSection workshopId={workshop.id} onReviewAdded={handleReviewAdded} />
        </div>
      </div>

      {/* Good places to explore together: events nearby, else farther events, else nearby studios, else hidden */}
      {nearbySection && <NearbySection {...nearbySection} />}
    </div>
  );

}
