-- ==========================================================================
-- 알림 위조 차단
--
-- 지금은 로그인한 사용자라면 누구나 "다른 사용자에게" 알림 행을 만들어 넣을 수 있다
-- (public.notifications 의 INSERT 정책이 auth.uid() IS NOT NULL 만 확인).
-- 앱 푸시가 붙으면 이것이 스팸 푸시와 가짜 안내의 통로가 된다.
--
-- 이 정책을 없애면 브라우저/앱은 알림을 만들 수 없다.
-- 알림은 SECURITY DEFINER 함수만 만든다: book_course, cancel_booking, respond_booking
--
-- !! 실행 순서 (어기면 회원이 승인/거절 알림을 못 받는다) !!
--   1) scripts/booking_respond.sql 실행
--   2) 예약 거절 사유 화면(브랜치 booking-reject-reason)을 배포
--   3) 이 파일 실행
--
-- 여러 번 실행해도 안전.
-- ==========================================================================

DROP POLICY IF EXISTS afm_notifications_insert ON public.notifications;

-- 남는 정책: 본인(또는 관리자)만 조회/읽음 처리/삭제. 읽음 처리로 알림을 다른 사람에게 옮길 수도 없다
-- (UPDATE 의 WITH CHECK 가 user_id = auth.uid() 를 요구한다).

NOTIFY pgrst, 'reload schema';

-- ROLLBACK (되돌리고 싶을 때만)
-- CREATE POLICY afm_notifications_insert ON public.notifications FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
