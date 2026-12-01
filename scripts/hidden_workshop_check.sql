-- ==========================================================================
-- 비공개/승인대기 공방이 "존재하는지"만 알려주는 함수 (내용은 절대 반환하지 않음)
-- 상세 페이지가 서버에서 공방을 못 찾았을 때, 404 대신 "비공개 공방입니다" 안내를 띄울지
-- 판단하는 데 쓴다. SUPABASE_SERVICE_ROLE_KEY 없이도 동작하도록 SECURITY DEFINER 로 만든다.
-- Supabase SQL Editor 에서 실행. 여러 번 실행해도 안전.
-- ==========================================================================
CREATE OR REPLACE FUNCTION public.workshop_exists(p_key text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workshops
    WHERE slug = p_key OR id::text = p_key
  )
$$;

GRANT EXECUTE ON FUNCTION public.workshop_exists(text) TO anon, authenticated;

-- 새 함수를 API(PostgREST)가 바로 인식하도록 스키마 캐시를 갱신
NOTIFY pgrst, 'reload schema';
