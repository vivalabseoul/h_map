-- ==========================================================================
-- 새 예약이 들어오면 운영자(super_admin, manager)에게도 알림
--
--  * 예약 테이블에 트리거를 하나 "추가"만 한다. 예약 함수(book_course)와 결제 관련 로직은 건드리지 않는다.
--  * 알림 행이 public.notifications 에 생기므로, 화면 알림(종)에 뜨고 앱 푸시 웹훅이 설정돼 있으면 푸시도 간다.
--  * 알림 만들기에 실패해도 예약은 그대로 저장된다.
--  * 담당 강사는 이미 알림을 받으므로 제외, 본인이 직접 신청한 경우도 제외.
--
-- Supabase SQL Editor 에서 통째로 실행. 여러 번 실행해도 안전.
-- ==========================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.notify_admins_of_booking()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  c          public.courses%ROWTYPE;
  raw_name   text;
  studio     text := '';
  class_name text := '';
  email      text;
BEGIN
  BEGIN
    SELECT * INTO c FROM public.courses WHERE id = NEW.course_id;
    IF FOUND THEN
      class_name := COALESCE(to_jsonb(c) -> 'title' ->> 'ko', to_jsonb(c) -> 'title' ->> 'en', to_jsonb(c) ->> 'title', '');
      SELECT to_jsonb(w) ->> 'name' INTO raw_name FROM public.workshops w WHERE w.id = c.workshop_id;
      BEGIN
        studio := COALESCE(raw_name::jsonb ->> 'ko', raw_name::jsonb ->> 'en', raw_name, '');
      EXCEPTION WHEN OTHERS THEN
        studio := COALESCE(raw_name, '');   -- the name is stored as plain text
      END;
    END IF;

    -- 해외 고객이 많아 연락은 이메일이 기본
    SELECT u.email INTO email FROM public.users u WHERE u.id = NEW.user_id;

    INSERT INTO public.notifications (user_id, title, message, link_url, is_read)
    SELECT u.id,
           '[새 예약] ' || studio,
           COALESCE(NEW.user_name, '회원') || '님 · ' || class_name || ' · '
             || COALESCE(NEW.selected_date::text, '') || ' ' || COALESCE(left(NEW.selected_time::text, 5), '')
             || ' (' || COALESCE(NEW.participants, 1) || '명)'
             || COALESCE(' · ' || email, ''),
           '/admin/bookings',
           false
    FROM public.users u
    WHERE u.role IN ('super_admin', 'manager')
      AND COALESCE(u.disabled, false) = false
      AND u.id IS DISTINCT FROM c.instructor_id
      AND u.id IS DISTINCT FROM NEW.user_id;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'admin booking notification failed: %', SQLERRM;
  END;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.notify_admins_of_booking() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notify_admins_of_booking ON public.bookings;
CREATE TRIGGER trg_notify_admins_of_booking
  AFTER INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.notify_admins_of_booking();

COMMIT;

-- ==========================================================================
-- ROLLBACK (되돌리고 싶을 때만)
-- BEGIN;
-- DROP TRIGGER IF EXISTS trg_notify_admins_of_booking ON public.bookings;
-- DROP FUNCTION IF EXISTS public.notify_admins_of_booking();
-- COMMIT;
