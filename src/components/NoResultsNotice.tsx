'use client';
import React from 'react';
import { useLanguage } from '@/context/LanguageContext';

interface NoResultsNoticeProps {
  /** What the visitor typed (empty when the cause is the region or a filter) */
  query: string;
  canClearSearch: boolean;
  canShowAllRegions: boolean;
  onClearSearch: () => void;
  onShowAllRegions: () => void;
}

/** Shown over the map when nothing matches, so an empty map is never the only answer. */
export default function NoResultsNotice({ query, canClearSearch, canShowAllRegions, onClearSearch, onShowAllRegions }: NoResultsNoticeProps) {
  const { t } = useLanguage();
  const hint = query.trim()
    ? t('search.no_results_hint').replace('{q}', query.trim())
    : t('search.no_results_hint_plain');

  return (
    <div
      role="status"
      style={{
        position: 'absolute',
        top: 16,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 1000,
        width: 'min(92%, 420px)',
        padding: '16px 18px',
        borderRadius: 14,
        background: '#fff',
        boxShadow: '0 8px 28px rgba(0,0,0,0.18)',
        textAlign: 'center',
      }}
    >
      <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: 6 }}>{t('search.no_results_title')}</div>
      <p style={{ margin: '0 0 12px', fontSize: '0.85rem', lineHeight: 1.5, color: 'var(--color-text-secondary)' }}>{hint}</p>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
        {canClearSearch && (
          <button type="button" className="btn btn-sm btn-primary" onClick={onClearSearch}>
            {t('search.clear_search')}
          </button>
        )}
        {canShowAllRegions && (
          <button type="button" className="btn btn-sm btn-secondary" onClick={onShowAllRegions}>
            {t('search.all_regions')}
          </button>
        )}
      </div>
    </div>
  );
}
