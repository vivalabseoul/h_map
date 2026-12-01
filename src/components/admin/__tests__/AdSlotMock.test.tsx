import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import AdSlotMock from '../AdSlotMock';
import { AD_SLOT_KEYS, type ResolvedAd } from '@/lib/ads';

const ad: ResolvedAd = {
  id: 'preview',
  title: '겨울 캔들 체험',
  body: '설명',
  href: null,
  external: false,
  advertiserName: '루낭트 스튜디오',
  advertiserType: 'partner_business',
};

const html = (slotKey: (typeof AD_SLOT_KEYS)[number], advertiserType: ResolvedAd['advertiserType'], isSample = false) =>
  renderToStaticMarkup(<AdSlotMock slotKey={slotKey} ad={ad} advertiserType={advertiserType} isSample={isSample} />);

const spots = (markup: string) => (markup.match(/광고 자리/g) || []).length;

describe('AdSlotMock', () => {
  it('draws one outlined ad spot for every slot that is shown on the site', () => {
    for (const key of AD_SLOT_KEYS.filter((k) => k !== 'course_page')) {
      const markup = html(key, 'partner_business');
      expect(spots(markup), key).toBe(1);
      expect(markup, key).toContain('겨울 캔들 체험');
    }
  });

  it('says that the course slot has no screen yet and draws no ad', () => {
    const markup = html('course_page', 'partner_business');
    expect(spots(markup)).toBe(0);
    expect(markup).toContain('아직 표시되는 화면이 없어요');
  });

  it('puts the studio advertiser in the first cell of the nearby list (no event nearby), others below the list', () => {
    const studio = html('studio_detail_bottom', 'workshop');
    const other = html('studio_detail_bottom', 'government');
    // the studio ad sits inside the three-cell list, so the grid contains it before the two grey cells
    expect(studio.indexOf('광고 자리')).toBeLessThan(studio.indexOf('장소'));
    // another advertiser's ad comes after the cells
    expect(other.lastIndexOf('장소')).toBeLessThan(other.indexOf('광고 자리'));
  });

  it('explains the placement rule for each slot', () => {
    expect(html('studio_detail_bottom', 'workshop')).toContain('공방 광고주는');
    expect(html('owner_bookings', 'workshop')).toContain('14일');
    expect(html('booking_complete', 'workshop')).toContain('코스 지도 아래');
  });

  it('tells the admin when the ad shown is only an example', () => {
    expect(html('booking_complete', 'workshop', true)).toContain('예시');
    expect(html('booking_complete', 'workshop', false)).not.toContain('예시</strong>');
  });
});
