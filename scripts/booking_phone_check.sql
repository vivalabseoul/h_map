-- ==========================================================================
-- 예약 연락처 검사 강화: +는 맨 앞에만, 숫자 7~15자리 (해외 번호 허용)
--
--  * book_course 의 연락처 검사 조건만 바꾼다. 인자·실행 권한·나머지 로직은 그대로.
--    (CREATE OR REPLACE 는 기존 실행 권한을 유지한다)
--  * 기존 예약 데이터는 건드리지 않는다. 새 신청에만 적용.
--  * 실행 전: booking_phone_check_verify.sql 로 실서버 정의를 확인할 것.
--  * 되돌리기: booking_phone_check_rollback.sql
-- ==========================================================================

CREATE OR REPLACE FUNCTION public.book_course(
  p_course_id uuid,
  p_date text,
  p_time text,
  p_participants integer,
  p_phone text,
  p_name text
)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  c public.courses%ROWTYPE;
  profile_disabled boolean;
  today date := (now() AT TIME ZONE 'Asia/Seoul')::date;
  booked integer;
  new_status text;
  new_id uuid;
  course_title text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED'; END IF;

  SELECT COALESCE(disabled, false) INTO profile_disabled FROM public.users WHERE id = uid;
  IF NOT FOUND OR profile_disabled THEN RAISE EXCEPTION 'ACCOUNT_DISABLED'; END IF;

  -- 같은 강의에 대한 동시 신청을 한 줄로 세운다
  SELECT * INTO c FROM public.courses WHERE id = p_course_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'COURSE_NOT_FOUND'; END IF;
  IF COALESCE(c.is_private, false) AND c.instructor_id <> uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'COURSE_NOT_FOUND';
  END IF;
  IF c.status::text <> 'open' THEN RAISE EXCEPTION 'COURSE_CLOSED'; END IF;

  -- 입력값 검증
  p_name := btrim(COALESCE(p_name, ''));
  p_phone := btrim(COALESCE(p_phone, ''));
  IF char_length(p_name) < 1 OR char_length(p_name) > 50
     -- 연락처: +는 맨 앞에만, 숫자 7~15자리 (src/lib/phone.ts 와 같은 기준)
     OR char_length(p_phone) > 30
     OR p_phone !~ '^\+?[0-9 ()-]+$'
     OR char_length(regexp_replace(p_phone, '[^0-9]', '', 'g')) NOT BETWEEN 7 AND 15
     OR p_date !~ '^\d{4}-\d{2}-\d{2}$'
     OR p_time !~ '^\d{2}:\d{2}$' THEN
    RAISE EXCEPTION 'INVALID_INPUT';
  END IF;
  IF p_participants IS NULL OR p_participants < 1 OR p_participants > c.max_participants THEN
    RAISE EXCEPTION 'INVALID_PARTICIPANTS';
  END IF;

  -- 날짜: 오늘 이후, 클래스 기간 안
  BEGIN
    PERFORM p_date::date;
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'INVALID_INPUT';
  END;
  IF p_date::date < today
     OR p_date < left(c.start_date::text, 10)
     OR (COALESCE(left(c.end_date::text, 10), '') <> '' AND p_date > left(c.end_date::text, 10)) THEN
    RAISE EXCEPTION 'DATE_NOT_AVAILABLE';
  END IF;

  -- 요일 / 시간
  IF COALESCE(array_length(c.available_days, 1), 0) > 0
     AND NOT (EXTRACT(DOW FROM p_date::date)::integer = ANY (c.available_days)) THEN
    RAISE EXCEPTION 'DAY_NOT_AVAILABLE';
  END IF;
  IF COALESCE(array_length(c.available_times, 1), 0) > 0
     AND NOT (p_time = ANY (c.available_times)) THEN
    RAISE EXCEPTION 'TIME_NOT_AVAILABLE';
  END IF;

  -- 같은 사람이 같은 시간대에 중복 신청하는 것 방지
  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE course_id = p_course_id AND user_id = uid
      AND selected_date::text = p_date AND left(selected_time::text, 5) = p_time
      AND status::text IN ('pending', 'confirmed')
  ) THEN
    RAISE EXCEPTION 'ALREADY_BOOKED';
  END IF;

  -- 정원
  booked := public.course_slot_booked(p_course_id, p_date, p_time);
  IF booked + p_participants > c.max_participants THEN
    RAISE EXCEPTION 'SLOT_FULL';
  END IF;

  new_status := CASE WHEN COALESCE(c.auto_approve, false) THEN 'confirmed' ELSE 'pending' END;

  -- jsonb_populate_record casts every value to the real column type (text / date / time / enum alike)
  INSERT INTO public.bookings (course_id, user_id, user_name, user_phone, status, selected_date, selected_time, participants)
  SELECT r.course_id, r.user_id, r.user_name, r.user_phone, r.status, r.selected_date, r.selected_time, r.participants
  FROM jsonb_populate_record(
    NULL::public.bookings,
    jsonb_build_object(
      'course_id', p_course_id, 'user_id', uid, 'user_name', p_name, 'user_phone', p_phone,
      'status', new_status, 'selected_date', p_date, 'selected_time', p_time, 'participants', p_participants
    )
  ) AS r
  RETURNING id INTO new_id;

  -- 강사에게 알림
  course_title := COALESCE(c.title ->> 'ko', c.title ->> 'en', '');
  IF c.instructor_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, title, message, link_url, is_read)
    VALUES (
      c.instructor_id,
      CASE WHEN new_status = 'confirmed' THEN '새로운 예약 (자동 확정)' ELSE '새로운 예약 신청' END,
      p_name || '님이 ' || course_title || ' ' || p_date || ' ' || p_time || ' (' || p_participants || '명) 예약을 '
        || CASE WHEN new_status = 'confirmed' THEN '했습니다.' ELSE '신청했습니다. 승인 대기 중입니다.' END,
      '/instructor/bookings',
      false
    );
  END IF;

  RETURN json_build_object('id', new_id, 'status', new_status);
END $$;
