-- ==========================================================================
-- 사이트 내 예약: 예약 생성/취소/잔여석 조회를 DB 함수로 처리
--
-- 왜 함수인가
--  * 정원 확인과 저장이 한 트랜잭션이라 동시에 신청해도 정원을 넘지 않는다 (강의 행을 잠금)
--  * RLS 때문에 일반 회원은 다른 사람의 예약을 못 보므로, 잔여석은 함수가 대신 계산한다
--  * 클라이언트가 bookings 에 직접 INSERT/상태 변경을 못 하게 막아 스스로 "확정" 처리하는 것을 방지
--
-- Supabase SQL Editor 에서 통째로 실행. 여러 번 실행해도 안전.
-- 전제: scripts/rls_hardening.sql 이 이미 적용되어 있어야 한다 (public.is_admin() 사용).
-- ==========================================================================

-- --------------------------------------------------------------------------
-- 1. 잔여석 계산용: 해당 시간대에 이미 잡힌 인원 (대기 + 확정)
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.course_slot_booked(p_course_id uuid, p_date text, p_time text)
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(SUM(participants), 0)::integer
  FROM public.bookings
  WHERE course_id = p_course_id
    AND selected_date::text = p_date
    AND left(selected_time::text, 5) = p_time
    AND status::text IN ('pending', 'confirmed')
$$;

-- --------------------------------------------------------------------------
-- 2. 예약 생성 (로그인 필수)
--    실패 시 RAISE EXCEPTION 의 메시지가 오류 코드:
--    LOGIN_REQUIRED, ACCOUNT_DISABLED, COURSE_NOT_FOUND, COURSE_CLOSED, INVALID_INPUT,
--    DATE_NOT_AVAILABLE, DAY_NOT_AVAILABLE, TIME_NOT_AVAILABLE, INVALID_PARTICIPANTS,
--    ALREADY_BOOKED, SLOT_FULL
-- --------------------------------------------------------------------------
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

-- --------------------------------------------------------------------------
-- 3. 예약 취소 (본인 예약만, 대기/확정 상태일 때만)
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_booking(p_booking_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  b public.bookings%ROWTYPE;
  c public.courses%ROWTYPE;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED'; END IF;

  SELECT * INTO b FROM public.bookings WHERE id = p_booking_id AND user_id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BOOKING_NOT_FOUND'; END IF;
  IF b.status::text NOT IN ('pending', 'confirmed') THEN RAISE EXCEPTION 'CANNOT_CANCEL'; END IF;

  UPDATE public.bookings SET status = 'cancelled' WHERE id = b.id;

  SELECT * INTO c FROM public.courses WHERE id = b.course_id;
  IF FOUND AND c.instructor_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, title, message, link_url, is_read)
    VALUES (
      c.instructor_id,
      '예약 취소',
      COALESCE(b.user_name, '회원') || '님이 ' || COALESCE(c.title ->> 'ko', c.title ->> 'en', '') || ' '
        || b.selected_date::text || ' ' || left(b.selected_time::text, 5) || ' 예약을 취소했습니다.',
      '/instructor/bookings',
      false
    );
  END IF;
END $$;

-- --------------------------------------------------------------------------
-- 4. 권한: 잔여석은 누구나, 예약/취소는 로그인 사용자만
-- --------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.book_course(uuid, text, text, integer, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_booking(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.course_slot_booked(uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_course(uuid, text, text, integer, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_booking(uuid) TO authenticated;

-- --------------------------------------------------------------------------
-- 5. bookings 직접 쓰기 차단
--    INSERT: 함수로만 가능 (정책 없음 = 거부)
--    UPDATE: 해당 강의의 강사와 관리자만 (승인/거절). 회원의 취소는 cancel_booking() 사용
-- --------------------------------------------------------------------------
DROP POLICY IF EXISTS afm_bookings_insert ON public.bookings;
DROP POLICY IF EXISTS afm_bookings_update ON public.bookings;

CREATE POLICY afm_bookings_update ON public.bookings FOR UPDATE
  USING (public.is_admin()
         OR EXISTS (SELECT 1 FROM public.courses c
                    WHERE c.id = bookings.course_id AND c.instructor_id = auth.uid()))
  WITH CHECK (public.is_admin()
         OR EXISTS (SELECT 1 FROM public.courses c
                    WHERE c.id = bookings.course_id AND c.instructor_id = auth.uid()));

-- 새 함수를 API(PostgREST)가 바로 인식하도록 스키마 캐시를 갱신
NOTIFY pgrst, 'reload schema';
