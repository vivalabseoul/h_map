'use client';
import React, { useState } from 'react';
import type { AdSlotKey, AdvertiserType, ResolvedAd } from '@/lib/ads';
import { AdPreview } from '@/components/ads/AdSlot';

// ---- wireframe pieces -----------------------------------------------------
const GREY = '#e5e7eb';
const GREY_DARK = '#d1d5db';

const Bar = ({ w = '100%', h = 10 }: { w?: string | number; h?: number }) => (
  <div style={{ width: w, height: h, borderRadius: 6, background: GREY }} />
);

const Block = ({ h, children, style }: { h: number; children?: React.ReactNode; style?: React.CSSProperties }) => (
  <div style={{ height: h, borderRadius: 10, background: GREY, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: '#6b7280', ...style }}>
    {children}
  </div>
);

/** Outlines the place where the ad appears. */
const Mark = ({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) => (
  <div style={{ position: 'relative', outline: '2px dashed var(--color-accent)', outlineOffset: 3, borderRadius: 12, ...style }}>
    <span style={{ position: 'absolute', top: -11, left: 10, zIndex: 2, background: 'var(--color-accent)', color: '#fff', fontSize: 10, fontWeight: 700, padding: '1px 8px', borderRadius: 8 }}>
      광고 자리
    </span>
    {children}
  </div>
);

const Phone = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div style={{ width: '100%', maxWidth: 360, margin: '0 auto', border: '1px solid var(--color-border)', borderRadius: 22, padding: 12, background: '#fff', boxShadow: '0 4px 16px rgba(0,0,0,0.08)' }}>
    <div style={{ textAlign: 'center', fontSize: 11, color: '#6b7280', paddingBottom: 8 }}>{title}</div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{children}</div>
  </div>
);

const Desk = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div style={{ width: '100%', maxWidth: 560, margin: '0 auto', border: '1px solid var(--color-border)', borderRadius: 12, background: '#fff', overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.08)' }}>
    <div style={{ padding: '6px 12px', fontSize: 11, color: '#6b7280', borderBottom: '1px solid var(--color-border)', background: '#fafafa' }}>{title}</div>
    <div style={{ display: 'flex', gap: 12, padding: 12 }}>
      <div style={{ flex: '0 0 84px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Bar h={12} w="70%" /><Bar /><Bar /><Bar /><Bar w="80%" />
      </div>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>{children}</div>
    </div>
  </div>
);

/** Three cells of the "nearby places" list: the ad can take the first one. */
const NearbyGrid = ({ ad, adInFirstCell }: { ad: ResolvedAd; adInFirstCell: boolean }) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
    {adInFirstCell ? (
      <Mark style={{ display: 'flex' }}>
        <AdPreview ad={ad} variant="nearby" />
      </Mark>
    ) : (
      <Block h={150}>장소</Block>
    )}
    <Block h={150}>장소</Block>
    <Block h={150}>장소</Block>
  </div>
);

// ---- the mocks ------------------------------------------------------------
function StudioDetailMock({ ad, advertiserType }: { ad: ResolvedAd; advertiserType: AdvertiserType }) {
  const [eventsNearby, setEventsNearby] = useState(false);
  // Same rule as the site: a studio advertiser takes the first cell of the studio list, which only appears when no event is nearby
  const inFirstCell = !eventsNearby && advertiserType === 'workshop';

  return (
    <>
      <div role="group" aria-label="근처 상황" style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
        {([[false, '근처에 행사가 없을 때'], [true, '근처에 행사가 있을 때']] as [boolean, string][]).map(([value, label]) => (
          <button
            key={label}
            type="button"
            onClick={() => setEventsNearby(value)}
            aria-pressed={eventsNearby === value}
            className="btn btn-sm btn-secondary"
            style={{ fontWeight: eventsNearby === value ? 700 : 400, borderColor: eventsNearby === value ? 'var(--color-accent)' : undefined }}
          >
            {label}
          </button>
        ))}
      </div>
      <Phone title="공방 상세 화면 (앱)">
        <Block h={80}>공방 사진</Block>
        <Bar w="60%" h={14} /><Bar /><Bar w="80%" />
        <Block h={54}>수강 가능한 클래스 · 예약하기</Block>
        <Bar w="40%" h={12} /><Bar /><Bar w="90%" />
        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 4 }}>
          {eventsNearby ? '함께 둘러보기 좋은 곳 (근처 축제)' : '근처에서 함께 해 볼 만한 클래스 (근처 공방)'}
        </div>
        <NearbyGrid ad={ad} adInFirstCell={inFirstCell} />
        {!inFirstCell && (
          <Mark>
            <AdPreview ad={ad} variant="card" />
          </Mark>
        )}
      </Phone>
    </>
  );
}

function EventDetailMock({ ad, advertiserType }: { ad: ResolvedAd; advertiserType: AdvertiserType }) {
  const inFirstCell = advertiserType === 'workshop';
  return (
    <Phone title="축제 상세 화면 (앱)">
      <Block h={80}>행사 포스터</Block>
      <Bar w="55%" h={14} /><Bar /><Bar w="85%" />
      <Block h={36}>일정 · 장소 · 길찾기</Block>
      <div style={{ fontSize: 12, fontWeight: 700, marginTop: 4 }}>행사 근처 공방</div>
      <NearbyGrid ad={ad} adInFirstCell={inFirstCell} />
      {!inFirstCell && (
        <Mark>
          <AdPreview ad={ad} variant="card" />
        </Mark>
      )}
    </Phone>
  );
}

function BookingCompleteMock({ ad }: { ad: ResolvedAd }) {
  return (
    <Phone title="예약 완료 화면 (앱)">
      <div style={{ textAlign: 'center' }}>
        <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#dcfce7', color: '#16a34a', margin: '0 auto 6px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>✓</div>
        <div style={{ fontWeight: 700, fontSize: 14 }}>예약 신청이 접수되었어요</div>
        <div style={{ margin: '6px auto 0', width: '70%' }}><Bar /></div>
      </div>
      <Block h={64}>오늘의 코스 지도 보기</Block>
      <Mark>
        <AdPreview ad={ad} variant="card" />
      </Mark>
      <div style={{ display: 'flex', gap: 8 }}>
        <Block h={34} style={{ flex: 1 }}>닫기</Block>
        <Block h={34} style={{ flex: 2, background: GREY_DARK }}>내 예약 보기</Block>
      </div>
    </Phone>
  );
}

function OwnerMock({ ad, kind }: { ad: ResolvedAd; kind: 'class' | 'bookings' }) {
  return (
    <Desk title={kind === 'class' ? '클래스 등록 화면 (강사·관리자)' : '예약 관리 화면 (강사·관리자)'}>
      <Mark>
        <AdPreview ad={ad} variant="owner" />
      </Mark>
      {kind === 'class' ? (
        <>
          <Bar w="40%" h={14} />
          <Block h={30} /><Block h={30} /><Block h={60} />
        </>
      ) : (
        <>
          <Bar w="40%" h={14} />
          <Block h={26} /><Block h={26} /><Block h={26} />
        </>
      )}
    </Desk>
  );
}

const NOTES: Record<AdSlotKey, string> = {
  studio_detail_bottom:
    '공방 상세 화면 맨 아래 "함께 둘러보기" 영역이에요. 공방 광고주는 근처에 행사가 없어 공방 목록이 나올 때 그 목록의 첫 칸에 들어가고, 그 외에는 목록 아래 카드로 보여요. 한 번에 1개만 나와요.',
  event_detail_studios:
    '축제 상세 화면의 "행사 근처 공방" 영역이에요. 공방 광고주는 목록의 첫 칸에, 그 외 광고주는 목록 아래 카드로 보여요. 한 번에 1개만 나와요.',
  booking_complete:
    '예약이 접수된 직후 완료 화면이에요. 예약 안내를 가리지 않도록 코스 지도 아래에 1개만 나와요.',
  course_page:
    '이 슬롯을 보여주는 화면은 아직 없어요. 지금 광고를 등록해도 사이트에는 나타나지 않아요. (코스 화면이 생기면 쓰여요.)',
  owner_class_new:
    '클래스 등록 화면 맨 위에 작은 카드 1개로 나와요. 강사와 관리자 계정에만 보이고, 닫기 버튼을 누르면 그 기기에서 14일 동안 다시 안 보여요.',
  owner_bookings:
    '예약 관리 화면 맨 위에 작은 카드 1개로 나와요. 강사와 관리자 계정에만 보이고, 닫기 버튼을 누르면 그 기기에서 14일 동안 다시 안 보여요.',
};

interface AdSlotMockProps {
  slotKey: AdSlotKey;
  ad: ResolvedAd;
  advertiserType: AdvertiserType;
  /** The ad shown is a made-up example (nothing typed yet) */
  isSample: boolean;
}

/** Shows, for the chosen slot, which screen the ad lives on and where exactly it sits. */
export default function AdSlotMock({ slotKey, ad, advertiserType, isSample }: AdSlotMockProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {slotKey === 'studio_detail_bottom' && <StudioDetailMock ad={ad} advertiserType={advertiserType} />}
      {slotKey === 'event_detail_studios' && <EventDetailMock ad={ad} advertiserType={advertiserType} />}
      {slotKey === 'booking_complete' && <BookingCompleteMock ad={ad} />}
      {slotKey === 'owner_class_new' && <OwnerMock ad={ad} kind="class" />}
      {slotKey === 'owner_bookings' && <OwnerMock ad={ad} kind="bookings" />}
      {slotKey === 'course_page' && (
        <div style={{ padding: 'var(--space-4)', border: '1px dashed var(--color-border)', borderRadius: 12, textAlign: 'center', color: 'var(--color-text-muted)' }}>
          아직 표시되는 화면이 없어요.
        </div>
      )}
      <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>{NOTES[slotKey]}</p>
      {isSample && (
        <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
          지금 보이는 광고 내용은 <strong>예시</strong>예요. 위에서 제목과 설명을 입력하면 실제 내용으로 바뀌어요.
        </p>
      )}
    </div>
  );
}
