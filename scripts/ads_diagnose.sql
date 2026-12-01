-- ==========================================================================
-- 광고가 안 나올 때: 등록된 광고마다 "왜 안 나오는지" 알려준다 (읽기만 한다. 아무것도 바꾸지 않는다)
-- Supabase SQL Editor 에서 실행.
-- ==========================================================================

-- 1) 광고가 몇 개 등록돼 있나
SELECT
  (SELECT COUNT(*) FROM public.advertisers) AS advertisers,
  (SELECT COUNT(*) FROM public.ads) AS ads;

-- 2) 광고마다 지금 노출 가능한지, 아니라면 이유
SELECT
  adv.name        AS advertiser,
  adv.type        AS advertiser_type,
  a.slot_key,
  a.target_region AS region,
  a.status        AS ad_status,
  adv.status      AS advertiser_status,
  a.starts_at,
  a.ends_at,
  w.status        AS studio_status,
  w.is_private    AS studio_private,
  CASE
    WHEN a.status <> 'active'                         THEN '광고가 "중지" 상태예요'
    WHEN adv.status <> 'active'                       THEN '광고주가 "중지" 상태예요'
    WHEN now() < a.starts_at                          THEN '아직 시작 전이에요 (시작일 확인)'
    WHEN now() >= a.ends_at                           THEN '이미 종료됐어요 (종료일 확인)'
    WHEN adv.type = 'workshop' AND w.id IS NULL       THEN '공방 광고주인데 연결된 공방이 없어요'
    WHEN adv.type = 'workshop' AND (w.status <> 'active' OR COALESCE(w.is_private, false))
                                                      THEN '연결된 공방이 비공개이거나 승인 대기 상태라 광고로 못 나가요'
    WHEN a.target_region IS NOT NULL                  THEN '지역 지정 광고예요: ' || a.target_region || ' 지역의 공방/축제 화면에서만 보여요'
    ELSE '노출 가능 (그래도 안 보이면 해당 슬롯 화면을 새로고침해 보세요)'
  END AS why
FROM public.ads a
JOIN public.advertisers adv ON adv.id = a.advertiser_id
LEFT JOIN public.workshops w ON w.id = adv.workshop_id
ORDER BY a.created_at DESC;
