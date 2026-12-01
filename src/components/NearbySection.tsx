'use client';
import React from 'react';
import Link from '@/components/LocalizedLink';
import { getFallbackImage } from '@/lib/imageUtils';
import styles from './DetailLayout.module.css';

export interface NearbyPlace {
  id: string;
  name: string;
  description: string;
  /** e.g. "📍 1.2km · 26.12.01" */
  subtitle: string;
  imageUrl?: string;
  linkUrl: string;
  /** Kind of place ("Studio", "Festival") */
  badgeText: string;
  badgeBg: string;
  badgeColor: string;
  /** Extra state under the subtitle, e.g. "Bookable" / "Classes coming soon" */
  chip?: { text: string; bg: string; color: string };
}

interface NearbySectionProps {
  title: string;
  /** Small grey text next to the title, e.g. the search radius */
  note?: string;
  places: NearbyPlace[];
}

/** "Good places to explore together". Renders nothing when there is nothing to show, so no empty title is left behind. */
export default function NearbySection({ title, note, places }: NearbySectionProps) {
  if (places.length === 0) return null;

  return (
    <div style={{ marginTop: 'var(--space-6)' }}>
      <h3 className={styles.sectionTitle}>
        {title}{' '}
        {note && <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--color-text-muted)' }}>{note}</span>}
      </h3>
      <div className={styles.nearbyGrid}>
        {places.map((place) => (
          <Link href={place.linkUrl} key={place.id} className={styles.nearbyCard}>
            <div className={styles.nearbyImageArea}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  place.imageUrl && place.imageUrl !== 'null' && place.imageUrl !== 'undefined'
                    ? place.imageUrl
                    : getFallbackImage(place.name + ' ' + place.description)
                }
                alt={place.name}
                className={styles.nearbyImage}
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = getFallbackImage('default');
                }}
              />
              <span className={styles.nearbyBadge} style={{ background: place.badgeBg, color: place.badgeColor }}>
                {place.badgeText}
              </span>
            </div>
            <div className={styles.nearbyContentArea}>
              <h4 className={styles.nearbyTitle}>{place.name}</h4>
              <div className={styles.nearbySubtitle}>{place.subtitle}</div>
              {place.chip && (
                <span
                  style={{
                    display: 'inline-block',
                    alignSelf: 'flex-start',
                    margin: '4px 0',
                    padding: '1px 8px',
                    borderRadius: '999px',
                    background: place.chip.bg,
                    color: place.chip.color,
                    fontSize: '0.7rem',
                    fontWeight: 700,
                  }}
                >
                  {place.chip.text}
                </span>
              )}
              <p className={styles.nearbyDescription}>{place.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
