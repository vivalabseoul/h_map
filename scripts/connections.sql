-- ==========================================================================
-- 연결 데이터: "축제 ↔ 공방" 이동과 지도 코스 이용을 개인 정보 없이 센다
--
-- 저장하는 것: 이벤트 종류, 출발/도착 장소 종류와 id(사람이 아니라 축제/공방), 언어, 시각
-- 저장하지 않는 것: IP, 사용자 ID, 기기 정보, 경로(URL)
--
-- 안전장치
--  * 테이블에는 직접 쓸 수 없다 (정책 없음). 기록은 record_connection_event() 함수로만 가능
--  * 함수가 이벤트 종류/장소 종류/언어를 허용 목록으로 검사하고, 장소가 실제로 존재하는지 확인한다
--  * 같은 (종류, 출발, 도착)이 1분에 20번을 넘거나 전체가 1분에 600건을 넘으면 조용히 무시한다
--  * 읽기, 통계, 삭제는 관리자만 (is_admin)
--  * 오래된 기록은 purge_connection_events() 로 지운다 (기본 90일)
--
-- Supabase SQL Editor 에서 통째로 실행. 여러 번 실행해도 안전.
-- 전제: scripts/rls_hardening.sql 적용 (public.is_admin() 사용)
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.connection_events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type       text NOT NULL CHECK (type IN ('nearby_click', 'course_map_open', 'course_map_directions')),
  from_kind  text NOT NULL CHECK (from_kind IN ('workshop', 'event')),
  from_id    uuid NOT NULL,
  to_kind    text CHECK (to_kind IN ('workshop', 'event')),
  to_id      uuid,
  locale     text NOT NULL CHECK (locale IN ('ko', 'en', 'ja', 'zh')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_connection_events_created ON public.connection_events (created_at);
CREATE INDEX IF NOT EXISTS idx_connection_events_pair ON public.connection_events (type, from_id, to_id, created_at);

ALTER TABLE public.connection_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS afm_connection_events_select ON public.connection_events;
CREATE POLICY afm_connection_events_select ON public.connection_events FOR SELECT USING (public.is_admin());
-- INSERT/UPDATE/DELETE 정책은 일부러 만들지 않는다 (= 직접 쓰기 거부)

-- --------------------------------------------------------------------------
-- 기록 함수 (누구나 호출 가능, 검증 후에만 저장)
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_connection_event(
  p_type text,
  p_from_kind text,
  p_from_id uuid,
  p_to_kind text,
  p_to_id uuid,
  p_locale text
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  from_ok boolean;
  to_ok boolean;
BEGIN
  IF p_type NOT IN ('nearby_click', 'course_map_open', 'course_map_directions')
     OR p_from_kind NOT IN ('workshop', 'event')
     OR p_from_id IS NULL
     OR p_locale NOT IN ('ko', 'en', 'ja', 'zh') THEN
    RETURN;
  END IF;

  -- nearby_click needs both ends; the map events only need the page they happened on
  IF p_type = 'nearby_click' AND (p_to_kind IS NULL OR p_to_id IS NULL) THEN RETURN; END IF;
  IF p_to_kind IS NOT NULL AND p_to_kind NOT IN ('workshop', 'event') THEN RETURN; END IF;

  -- the places must exist (public ones only for studios)
  from_ok := CASE p_from_kind
    WHEN 'workshop' THEN EXISTS (SELECT 1 FROM public.workshops WHERE id = p_from_id AND status = 'active' AND COALESCE(is_private, false) = false)
    ELSE EXISTS (SELECT 1 FROM public.flea_markets WHERE id = p_from_id)
  END;
  IF NOT from_ok THEN RETURN; END IF;

  IF p_to_id IS NOT NULL THEN
    to_ok := CASE p_to_kind
      WHEN 'workshop' THEN EXISTS (SELECT 1 FROM public.workshops WHERE id = p_to_id AND status = 'active' AND COALESCE(is_private, false) = false)
      ELSE EXISTS (SELECT 1 FROM public.flea_markets WHERE id = p_to_id)
    END;
    IF NOT to_ok THEN RETURN; END IF;
  END IF;

  -- blunt scripted floods: per pair and overall (no IP is kept, so this is the only brake)
  IF (SELECT COUNT(*) FROM public.connection_events
      WHERE created_at > now() - interval '1 minute'
        AND type = p_type AND from_id = p_from_id AND to_id IS NOT DISTINCT FROM p_to_id) >= 20 THEN
    RETURN;
  END IF;
  IF (SELECT COUNT(*) FROM public.connection_events WHERE created_at > now() - interval '1 minute') >= 600 THEN
    RETURN;
  END IF;

  INSERT INTO public.connection_events (type, from_kind, from_id, to_kind, to_id, locale)
  VALUES (p_type, p_from_kind, p_from_id, p_to_kind, p_to_id, p_locale);
END $$;

REVOKE ALL ON FUNCTION public.record_connection_event(text, text, uuid, text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_connection_event(text, text, uuid, text, uuid, text) TO anon, authenticated;

-- --------------------------------------------------------------------------
-- 통계 (관리자 전용): 기간 안의 종류별/일별/방향별/상위 장소
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.connection_stats(p_from date, p_to date)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  result json;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'NOT_ALLOWED'; END IF;

  WITH e AS (
    SELECT * FROM public.connection_events
    WHERE created_at >= p_from::timestamptz
      AND created_at < (p_to + 1)::timestamptz
  )
  SELECT json_build_object(
    'by_type', COALESCE((SELECT json_agg(t) FROM (
        SELECT type, COUNT(*)::int AS count FROM e GROUP BY type ORDER BY type) t), '[]'::json),
    'by_day', COALESCE((SELECT json_agg(t) FROM (
        SELECT (created_at AT TIME ZONE 'Asia/Seoul')::date AS day, type, COUNT(*)::int AS count
        FROM e GROUP BY 1, 2 ORDER BY 1, 2) t), '[]'::json),
    'by_direction', COALESCE((SELECT json_agg(t) FROM (
        SELECT from_kind, to_kind, COUNT(*)::int AS count
        FROM e WHERE type = 'nearby_click' GROUP BY from_kind, to_kind ORDER BY count DESC) t), '[]'::json),
    'top_pairs', COALESCE((SELECT json_agg(t) FROM (
        SELECT e.from_kind, e.from_id, e.to_kind, e.to_id, COUNT(*)::int AS count,
               CASE e.from_kind WHEN 'workshop' THEN (SELECT COALESCE(w.name ->> 'ko', w.name ->> 'en') FROM public.workshops w WHERE w.id = e.from_id)
                                ELSE (SELECT COALESCE(m.name ->> 'ko', m.name ->> 'en') FROM public.flea_markets m WHERE m.id = e.from_id) END AS from_name,
               CASE e.to_kind WHEN 'workshop' THEN (SELECT COALESCE(w.name ->> 'ko', w.name ->> 'en') FROM public.workshops w WHERE w.id = e.to_id)
                              ELSE (SELECT COALESCE(m.name ->> 'ko', m.name ->> 'en') FROM public.flea_markets m WHERE m.id = e.to_id) END AS to_name
        FROM e WHERE e.type = 'nearby_click'
        GROUP BY e.from_kind, e.from_id, e.to_kind, e.to_id
        ORDER BY count DESC LIMIT 20) t), '[]'::json)
  ) INTO result;

  RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.connection_stats(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.connection_stats(date, date) TO authenticated;

-- --------------------------------------------------------------------------
-- 오래된 기록 정리 (관리자 전용). 지운 줄 수를 돌려준다
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purge_connection_events(p_days integer DEFAULT 90)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  removed integer;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'NOT_ALLOWED'; END IF;
  IF p_days IS NULL OR p_days < 7 THEN p_days := 90; END IF;
  DELETE FROM public.connection_events WHERE created_at < now() - make_interval(days => p_days);
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END $$;

REVOKE ALL ON FUNCTION public.purge_connection_events(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purge_connection_events(integer) TO authenticated;

NOTIFY pgrst, 'reload schema';

-- ==========================================================================
-- ROLLBACK (되돌리고 싶을 때만 실행)
-- ==========================================================================
-- DROP FUNCTION IF EXISTS public.purge_connection_events(integer);
-- DROP FUNCTION IF EXISTS public.connection_stats(date, date);
-- DROP FUNCTION IF EXISTS public.record_connection_event(text, text, uuid, text, uuid, text);
-- DROP TABLE IF EXISTS public.connection_events;
