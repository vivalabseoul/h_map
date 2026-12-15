-- ============================================================================
-- 예약 관리 화면에 예약자 이메일 표시
--
-- 강사는 RLS(users: 본인 또는 관리자만 조회) 때문에 고객 이메일을 직접 읽을 수 없다.
-- users 테이블은 그대로 두고, "내 수업에 들어온 예약"의 이메일만 돌려주는 함수를 추가한다.
--   - 수업 강사: 자기 수업 예약의 이메일만
--   - 관리자: 전체
--   - 비로그인: 실행 불가
-- 기존 테이블·정책·예약 로직은 바꾸지 않는다. Supabase SQL Editor 에서 실행.
-- 되돌리기: DROP FUNCTION public.booking_contact_emails();
-- ============================================================================
CREATE OR REPLACE FUNCTION public.booking_contact_emails()
RETURNS TABLE (booking_id text, email text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.id::text,
         COALESCE(NULLIF(u.email::text, ''), a.email::text)
    FROM public.bookings b
    JOIN public.courses c ON c.id = b.course_id
    LEFT JOIN public.users u ON u.id::text = b.user_id::text
    LEFT JOIN auth.users a ON a.id::text = b.user_id::text
   WHERE auth.uid() IS NOT NULL
     AND (c.instructor_id::text = auth.uid()::text OR public.is_admin());
$$;

REVOKE ALL ON FUNCTION public.booking_contact_emails() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_contact_emails() TO authenticated;
