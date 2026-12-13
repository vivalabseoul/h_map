-- ==========================================================================
-- 클릭 집계 개선: 방문자 구분 + "최근 N일 고유 방문자" 랭킹
--
--  * workshop_clicks 에 visitor_id (브라우저 익명 ID, IP 아님) 컬럼을 추가한다
--  * increment_workshop_click 에 선택 인자 p_visitor_id 를 추가한다
--      - 예전 방식(인자 2개) 호출도 그대로 동작한다: p_visitor_id 는 기본값 NULL
--      - 형식이 올바르지 않은 값은 서버에서도 NULL 로 바꾼다
--  * popular_workshops / popular_summary: 관리자만 결과를 받는 집계 함수 (anon 은 실행 권한 없음)
--
-- 실행 순서 (중요): 1) 이 SQL 먼저  2) 그다음 코드 배포
--   - 코드(새 클라이언트)가 먼저 나가면 3번째 인자를 모르는 DB 가 호출을 거부해서 그 사이 클릭이 기록되지 않는다.
--   - SQL 이 먼저 나가면 현재 배포된 클라이언트(인자 2개)도 정상 동작한다.
--
-- 전체가 하나의 트랜잭션이라 DROP 과 CREATE 사이에 클릭이 실패하는 순간이 없다.
-- Supabase SQL Editor 에서 통째로 실행. 여러 번 실행해도 안전.
-- ==========================================================================

BEGIN;

ALTER TABLE public.workshop_clicks ADD COLUMN IF NOT EXISTS visitor_id text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workshop_clicks_visitor_id_format') THEN
    ALTER TABLE public.workshop_clicks
      ADD CONSTRAINT workshop_clicks_visitor_id_format
      CHECK (visitor_id IS NULL OR visitor_id ~ '^[A-Za-z0-9-]{8,64}$');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_workshop_clicks_rank
  ON public.workshop_clicks (created_at, workshop_id)
  WHERE link_type IN ('map_pin', 'list_item');

-- 인자 2개짜리를 지우고 인자 3개(마지막은 기본값 NULL)로 다시 만든다.
-- (같은 이름으로 두 개를 두면 인자 2개 호출이 모호해져서 실패한다)
DROP FUNCTION IF EXISTS public.increment_workshop_click(uuid, text);

CREATE OR REPLACE FUNCTION public.increment_workshop_click(
  p_workshop_id uuid,
  p_link_type text,
  p_visitor_id text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_visitor text := CASE WHEN p_visitor_id ~ '^[A-Za-z0-9-]{8,64}$' THEN p_visitor_id ELSE NULL END;
BEGIN
  IF p_link_type NOT IN ('website','instagram','youtube','share','nav','map_pin','list_item') THEN
    RETURN;
  END IF;

  INSERT INTO public.workshop_clicks (workshop_id, link_type, visitor_id)
  VALUES (p_workshop_id, p_link_type, v_visitor);

  UPDATE public.workshops SET
    website_clicks   = COALESCE(website_clicks, 0)   + (p_link_type = 'website')::int,
    instagram_clicks = COALESCE(instagram_clicks, 0) + (p_link_type = 'instagram')::int,
    youtube_clicks   = COALESCE(youtube_clicks, 0)   + (p_link_type = 'youtube')::int,
    share_clicks     = COALESCE(share_clicks, 0)     + (p_link_type = 'share')::int,
    nav_clicks       = COALESCE(nav_clicks, 0)       + (p_link_type = 'nav')::int,
    map_pin_clicks   = COALESCE(map_pin_clicks, 0)   + (p_link_type = 'map_pin')::int,
    list_clicks      = COALESCE(list_clicks, 0)      + (p_link_type = 'list_item')::int,
    total_clicks     = COALESCE(total_clicks, 0)
                       + (p_link_type IN ('website','instagram','youtube','share','nav'))::int
  WHERE id = p_workshop_id;
END $$;

REVOKE ALL ON FUNCTION public.increment_workshop_click(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_workshop_click(uuid, text, text) TO anon, authenticated;

-- 공방별 집계 (지도 핀 + 목록 클릭 기준). 관리자가 아니면 빈 결과.
CREATE OR REPLACE FUNCTION public.popular_workshops(p_days int DEFAULT 30)
RETURNS TABLE (workshop_id uuid, unique_visitors bigint, clicks bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN RETURN; END IF;
  RETURN QUERY
    SELECT c.workshop_id,
           count(DISTINCT c.visitor_id),   -- visitor_id 가 없는 예전 기록은 방문자 수에서 빠진다 (클릭 수에는 포함)
           count(*)
    FROM public.workshop_clicks c
    WHERE c.link_type IN ('map_pin', 'list_item')
      AND c.created_at >= now() - make_interval(days => GREATEST(1, LEAST(COALESCE(p_days, 30), 365)))
    GROUP BY c.workshop_id;
END $$;

-- 전체 표본 수 (같은 기준). 방문자는 공방과 상관없이 한 번만 센다.
CREATE OR REPLACE FUNCTION public.popular_summary(p_days int DEFAULT 30)
RETURNS TABLE (clicks bigint, unique_visitors bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN RETURN; END IF;
  RETURN QUERY
    SELECT count(*), count(DISTINCT c.visitor_id)
    FROM public.workshop_clicks c
    WHERE c.link_type IN ('map_pin', 'list_item')
      AND c.created_at >= now() - make_interval(days => GREATEST(1, LEAST(COALESCE(p_days, 30), 365)));
END $$;

REVOKE ALL ON FUNCTION public.popular_workshops(int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.popular_summary(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.popular_workshops(int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.popular_summary(int) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;

-- ==========================================================================
-- 확인 (읽기만)
--   -- 기존 방식(인자 2개)도 되는지: 에러 없이 끝나야 한다 (실제로 클릭 1건이 기록되니 필요할 때만)
--   -- select public.increment_workshop_click('<공방 id>'::uuid, 'list_item');
--   select proname, pg_get_function_arguments(oid) from pg_proc
--    where proname in ('increment_workshop_click','popular_workshops','popular_summary');
-- ==========================================================================

-- ==========================================================================
-- ROLLBACK (되돌리고 싶을 때만 아래를 실행. visitor_id 컬럼을 지우면 저장된 방문자 ID 는 사라진다)
-- ==========================================================================
-- BEGIN;
-- DROP FUNCTION IF EXISTS public.popular_workshops(int);
-- DROP FUNCTION IF EXISTS public.popular_summary(int);
-- DROP FUNCTION IF EXISTS public.increment_workshop_click(uuid, text, text);
-- CREATE OR REPLACE FUNCTION public.increment_workshop_click(p_workshop_id uuid, p_link_type text)
-- RETURNS void
-- LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
-- AS $$
-- BEGIN
--   IF p_link_type NOT IN ('website','instagram','youtube','share','nav','map_pin','list_item') THEN
--     RETURN;
--   END IF;
--   INSERT INTO public.workshop_clicks (workshop_id, link_type) VALUES (p_workshop_id, p_link_type);
--   UPDATE public.workshops SET
--     website_clicks   = COALESCE(website_clicks, 0)   + (p_link_type = 'website')::int,
--     instagram_clicks = COALESCE(instagram_clicks, 0) + (p_link_type = 'instagram')::int,
--     youtube_clicks   = COALESCE(youtube_clicks, 0)   + (p_link_type = 'youtube')::int,
--     share_clicks     = COALESCE(share_clicks, 0)     + (p_link_type = 'share')::int,
--     nav_clicks       = COALESCE(nav_clicks, 0)       + (p_link_type = 'nav')::int,
--     map_pin_clicks   = COALESCE(map_pin_clicks, 0)   + (p_link_type = 'map_pin')::int,
--     list_clicks      = COALESCE(list_clicks, 0)      + (p_link_type = 'list_item')::int,
--     total_clicks     = COALESCE(total_clicks, 0)
--                        + (p_link_type IN ('website','instagram','youtube','share','nav'))::int
--   WHERE id = p_workshop_id;
-- END $$;
-- GRANT EXECUTE ON FUNCTION public.increment_workshop_click(uuid, text) TO anon, authenticated;
-- DROP INDEX IF EXISTS public.idx_workshop_clicks_rank;
-- ALTER TABLE public.workshop_clicks DROP CONSTRAINT IF EXISTS workshop_clicks_visitor_id_format;
-- ALTER TABLE public.workshop_clicks DROP COLUMN IF EXISTS visitor_id;
-- NOTIFY pgrst, 'reload schema';
-- COMMIT;
