-- ==========================================================================
-- 예전에 만든 전체 허용 정책 정리 (2026-12-16 실서버에 적용함)
--
--  * role_requests: 비로그인도 신청 기록을 읽고 수정할 수 있었다
--  * business_cards: 비로그인도 명함 사진 목록을 보고 내려받을 수 있었다
-- 정책은 하나라도 허용하면 통과하므로, 새 정책을 추가해도 옛 정책을 지우지 않으면 소용없다.
-- 데이터는 바꾸지 않는다. 여러 번 실행해도 안전.
--
-- 점검: SELECT schemaname, tablename, policyname, cmd, roles, qual, with_check
--         FROM pg_policies WHERE schemaname IN ('public','storage') AND policyname NOT LIKE 'afm\_%';
-- ==========================================================================
BEGIN;
DROP POLICY IF EXISTS "Admins can update role requests" ON public.role_requests;
DROP POLICY IF EXISTS "Admins can view all role requests" ON public.role_requests;
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.role_requests;
DROP POLICY IF EXISTS "Enable select for admins" ON public.role_requests;
DROP POLICY IF EXISTS "Enable update for admins" ON public.role_requests;
DROP POLICY IF EXISTS "Users can insert own role requests" ON public.role_requests;
DROP POLICY IF EXISTS "Users can view own role requests" ON public.role_requests;

DROP POLICY IF EXISTS "Public Access" ON storage.objects;
DROP POLICY IF EXISTS afm_bc_select ON storage.objects;
CREATE POLICY afm_bc_select ON storage.objects FOR SELECT
  USING (bucket_id = 'business_cards' AND public.is_admin());
COMMIT;
