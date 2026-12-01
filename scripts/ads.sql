-- ==========================================================================
-- 자체 광고 슬롯: 광고주(advertisers) / 광고(ads) / 노출·클릭 기록(ad_events)
--
-- 모두 "추가"만 한다: 기존 테이블, 정책, 예약/결제 로직은 건드리지 않는다.
--
-- 읽기/쓰기 규칙
--  * advertisers, ads : 관리자만 읽고 쓴다 (연락처 등이 공개되지 않도록 직접 읽기 금지)
--  * 화면은 get_active_ads() 함수로만 읽는다. 연락처 없이, 지금 노출 가능한 광고만 돌려준다
--  * ad_events : 직접 쓰기 금지. record_ad_event() 함수로만 기록 (검증 + 도배 방지), 읽기는 관리자만
--
-- 개인 정보: ad_events 에는 광고 id, 종류(노출/클릭), 언어, 경로(쿼리 제거), 시각만 저장한다.
--            IP, 사용자 ID, 기기 정보는 컬럼 자체가 없다.
--
-- Supabase SQL Editor 에서 통째로 실행. 여러 번 실행해도 안전.
-- 전제: scripts/rls_hardening.sql 적용 (public.is_admin(), public.app_role() 사용)
-- ==========================================================================

-- --------------------------------------------------------------------------
-- 1. 광고주
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.advertisers (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  type        text NOT NULL CHECK (type IN ('workshop', 'partner_business', 'government', 'festival')),
  contact     text CHECK (contact IS NULL OR char_length(contact) <= 200),
  logo_url    text CHECK (logo_url IS NULL OR logo_url ~* '^https://'),
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  -- type = 'workshop' 일 때 실제 공방 데이터(이름, 사진, 링크)를 쓰기 위한 연결
  workshop_id uuid REFERENCES public.workshops(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- --------------------------------------------------------------------------
-- 2. 광고
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ads (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advertiser_id   uuid NOT NULL REFERENCES public.advertisers(id) ON DELETE CASCADE,
  target_audience text NOT NULL CHECK (target_audience IN ('consumer', 'workshop_owner')),
  slot_key        text NOT NULL,
  -- 시·도 키(예: '서울'). 비우면 전국
  target_region   text,
  starts_at       timestamptz NOT NULL,
  ends_at         timestamptz NOT NULL,
  status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  priority        integer NOT NULL DEFAULT 0 CHECK (priority BETWEEN -100 AND 100),
  -- 언어별 문구 {"ko": "...", "en": "..."}. 비어 있는 언어는 한국어로 보여준다
  headline        jsonb NOT NULL DEFAULT '{}'::jsonb,
  body            jsonb NOT NULL DEFAULT '{}'::jsonb,
  image_url       text CHECK (image_url IS NULL OR image_url ~* '^https://'),
  -- 사이트 안 경로(/ko/...) 또는 https 주소만 허용 (javascript: 같은 것 차단)
  link_url        text CHECK (link_url IS NULL OR link_url ~* '^(https?://|/)'),
  created_by      uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  -- 슬롯은 대상(audience)에 맞는 것만
  CHECK (
    (target_audience = 'consumer'
      AND slot_key IN ('studio_detail_bottom', 'event_detail_studios', 'booking_complete', 'course_page'))
    OR
    (target_audience = 'workshop_owner'
      AND slot_key IN ('owner_class_new', 'owner_bookings'))
  )
);

CREATE INDEX IF NOT EXISTS idx_ads_slot_live ON public.ads (slot_key, status, starts_at, ends_at);

CREATE OR REPLACE FUNCTION public.ads_touch_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_advertisers_touch ON public.advertisers;
CREATE TRIGGER trg_advertisers_touch BEFORE UPDATE ON public.advertisers
  FOR EACH ROW EXECUTE FUNCTION public.ads_touch_updated_at();
DROP TRIGGER IF EXISTS trg_ads_touch ON public.ads;
CREATE TRIGGER trg_ads_touch BEFORE UPDATE ON public.ads
  FOR EACH ROW EXECUTE FUNCTION public.ads_touch_updated_at();

ALTER TABLE public.advertisers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS afm_advertisers_admin ON public.advertisers;
CREATE POLICY afm_advertisers_admin ON public.advertisers FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS afm_ads_admin ON public.ads;
CREATE POLICY afm_ads_admin ON public.ads FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- --------------------------------------------------------------------------
-- 3. 화면용 조회: 지금 노출 가능한 광고만, 연락처 없이
--    조건: 광고 active + 광고주 active + 기간 안 + 슬롯/지역 일치
--          광고주가 공방이면 그 공방도 공개/승인 상태여야 한다
--          공방 사장님용(workshop_owner) 광고는 강사/관리자 계정에게만
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_active_ads(p_slot text, p_region text DEFAULT NULL, p_limit integer DEFAULT 1)
RETURNS json
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(json_agg(row_to_json(r)), '[]'::json) FROM (
    SELECT
      a.id, a.slot_key, a.headline, a.body, a.image_url, a.link_url, a.target_audience,
      adv.name AS advertiser_name, adv.type AS advertiser_type, adv.logo_url,
      w.id AS workshop_id, w.slug AS workshop_slug, w.name AS workshop_name,
      (to_jsonb(w.images) ->> 0) AS workshop_image  -- works whether images is text[] or jsonb
    FROM public.ads a
    JOIN public.advertisers adv ON adv.id = a.advertiser_id
    LEFT JOIN public.workshops w
           ON w.id = adv.workshop_id AND w.status = 'active' AND COALESCE(w.is_private, false) = false
    WHERE a.slot_key = p_slot
      AND a.status = 'active'
      AND adv.status = 'active'
      AND now() >= a.starts_at AND now() < a.ends_at
      AND (a.target_region IS NULL OR a.target_region = p_region)
      AND (adv.type <> 'workshop' OR w.id IS NOT NULL)
      AND (a.target_audience = 'consumer' OR public.app_role() IN ('instructor', 'manager', 'super_admin'))
    ORDER BY a.priority DESC, random()
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 1), 1), 5)
  ) r
$$;

GRANT EXECUTE ON FUNCTION public.get_active_ads(text, text, integer) TO anon, authenticated;

-- --------------------------------------------------------------------------
-- 4. 노출/클릭 기록 (개인 정보 없음)
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ad_events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ad_id      uuid NOT NULL REFERENCES public.ads(id) ON DELETE CASCADE,
  type       text NOT NULL CHECK (type IN ('impression', 'click')),
  locale     text NOT NULL CHECK (locale IN ('ko', 'en', 'ja', 'zh')),
  path       text NOT NULL CHECK (char_length(path) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ad_events_ad_time ON public.ad_events (ad_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ad_events_time ON public.ad_events (created_at);

ALTER TABLE public.ad_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS afm_ad_events_select ON public.ad_events;
CREATE POLICY afm_ad_events_select ON public.ad_events FOR SELECT USING (public.is_admin());
-- INSERT/UPDATE/DELETE 정책은 일부러 만들지 않는다 (= 직접 쓰기 거부)

CREATE OR REPLACE FUNCTION public.record_ad_event(p_ad_id uuid, p_type text, p_locale text, p_path text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  clean_path text;
BEGIN
  IF p_ad_id IS NULL OR p_type NOT IN ('impression', 'click') OR p_locale NOT IN ('ko', 'en', 'ja', 'zh') THEN
    RETURN;
  END IF;

  -- keep only the path: no query string, no hash
  clean_path := split_part(split_part(COALESCE(p_path, ''), '?', 1), '#', 1);
  IF clean_path !~ '^/[A-Za-z0-9/_.%~-]{0,199}$' THEN RETURN; END IF;

  -- only ads that are live right now are counted
  IF NOT EXISTS (
    SELECT 1 FROM public.ads a JOIN public.advertisers adv ON adv.id = a.advertiser_id
    WHERE a.id = p_ad_id AND a.status = 'active' AND adv.status = 'active'
      AND now() >= a.starts_at AND now() < a.ends_at
  ) THEN
    RETURN;
  END IF;

  -- blunt scripted floods (no IP is kept, so this is the only brake)
  IF (SELECT COUNT(*) FROM public.ad_events
      WHERE created_at > now() - interval '1 minute' AND ad_id = p_ad_id AND type = p_type) >= 120 THEN
    RETURN;
  END IF;
  IF (SELECT COUNT(*) FROM public.ad_events WHERE created_at > now() - interval '1 minute') >= 600 THEN
    RETURN;
  END IF;

  INSERT INTO public.ad_events (ad_id, type, locale, path) VALUES (p_ad_id, p_type, p_locale, clean_path);
END $$;

REVOKE ALL ON FUNCTION public.record_ad_event(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_ad_event(uuid, text, text, text) TO anon, authenticated;

-- --------------------------------------------------------------------------
-- 5. 통계 (관리자 전용): 광고별 노출/클릭/CTR + 일별
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ad_stats(p_from date, p_to date)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  result json;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'NOT_ALLOWED'; END IF;

  WITH e AS (
    SELECT * FROM public.ad_events
    WHERE created_at >= p_from::timestamptz AND created_at < (p_to + 1)::timestamptz
  )
  SELECT json_build_object(
    'by_ad', COALESCE((SELECT json_agg(t) FROM (
        SELECT ad_id,
               COUNT(*) FILTER (WHERE type = 'impression')::int AS impressions,
               COUNT(*) FILTER (WHERE type = 'click')::int AS clicks
        FROM e GROUP BY ad_id) t), '[]'::json),
    'by_day', COALESCE((SELECT json_agg(t) FROM (
        SELECT (created_at AT TIME ZONE 'Asia/Seoul')::date AS day,
               COUNT(*) FILTER (WHERE type = 'impression')::int AS impressions,
               COUNT(*) FILTER (WHERE type = 'click')::int AS clicks
        FROM e GROUP BY 1 ORDER BY 1) t), '[]'::json)
  ) INTO result;

  RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.ad_stats(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ad_stats(date, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.purge_ad_events(p_days integer DEFAULT 90)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  removed integer;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'NOT_ALLOWED'; END IF;
  IF p_days IS NULL OR p_days < 7 THEN p_days := 90; END IF;
  DELETE FROM public.ad_events WHERE created_at < now() - make_interval(days => p_days);
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END $$;

REVOKE ALL ON FUNCTION public.purge_ad_events(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purge_ad_events(integer) TO authenticated;

NOTIFY pgrst, 'reload schema';

-- ==========================================================================
-- ROLLBACK (되돌리고 싶을 때만 실행. 광고 데이터와 기록이 모두 지워진다)
-- ==========================================================================
-- DROP FUNCTION IF EXISTS public.purge_ad_events(integer);
-- DROP FUNCTION IF EXISTS public.ad_stats(date, date);
-- DROP FUNCTION IF EXISTS public.record_ad_event(uuid, text, text, text);
-- DROP FUNCTION IF EXISTS public.get_active_ads(text, text, integer);
-- DROP TABLE IF EXISTS public.ad_events;
-- DROP TABLE IF EXISTS public.ads;
-- DROP TABLE IF EXISTS public.advertisers;
-- DROP FUNCTION IF EXISTS public.ads_touch_updated_at();
