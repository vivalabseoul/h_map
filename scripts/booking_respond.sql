-- ==========================================================================
-- 강사/관리자의 예약 처리(승인·거절·취소)를 DB 함수 하나로 처리 + 거절/취소 사유 저장
--
--  * bookings.status_reason : 거절 또는 강사 취소 사유 (회원에게 보여준다)
--  * respond_booking()      : 허용된 상태 변화만 통과시키고, 회원에게 알림(회원의 언어로)을 만든다
--      confirm : 승인 대기 → 확정, 거절됨 → 확정(다시 승인, 정원 재확인)
--      reject  : 승인 대기 → 거절됨  (사유 2자 이상 필수)
--      cancel  : 확정 → 취소됨        (사유 선택)
--  * bookings 직접 UPDATE 정책을 없애, 이제 상태 변경은 이 함수와 cancel_booking() 으로만 가능
--
-- Supabase SQL Editor 에서 통째로 실행. 여러 번 실행해도 안전.
-- 전제: booking_rpc.sql 이 먼저 적용되어 있어야 한다.
-- ==========================================================================

ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS status_reason text;

CREATE OR REPLACE FUNCTION public.respond_booking(
  p_booking_id uuid,
  p_action text,
  p_reason text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  b public.bookings%ROWTYPE;
  c public.courses%ROWTYPE;
  cur text;
  new_status text;
  reason text := btrim(COALESCE(p_reason, ''));
  loc text;
  course_name text;
  when_text text;
  note_title text;
  note_msg text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED'; END IF;

  SELECT * INTO b FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BOOKING_NOT_FOUND'; END IF;

  SELECT * INTO c FROM public.courses WHERE id = b.course_id;
  IF NOT FOUND OR NOT (c.instructor_id = uid OR public.is_admin()) THEN
    RAISE EXCEPTION 'NOT_ALLOWED';
  END IF;

  IF char_length(reason) > 300 THEN RAISE EXCEPTION 'INVALID_REASON'; END IF;
  cur := b.status::text;

  IF p_action = 'confirm' THEN
    IF cur NOT IN ('pending', 'rejected') THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;
    -- a rejected booking no longer holds seats, so approving it again must re-check the capacity
    IF cur = 'rejected'
       AND public.course_slot_booked(b.course_id, b.selected_date::text, left(b.selected_time::text, 5)) + b.participants > c.max_participants THEN
      RAISE EXCEPTION 'SLOT_FULL';
    END IF;
    new_status := 'confirmed';
    reason := '';
  ELSIF p_action = 'reject' THEN
    IF cur <> 'pending' THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;
    IF char_length(reason) < 2 THEN RAISE EXCEPTION 'INVALID_REASON'; END IF;
    new_status := 'rejected';
  ELSIF p_action = 'cancel' THEN
    IF cur <> 'confirmed' THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;
    new_status := 'cancelled';
  ELSE
    RAISE EXCEPTION 'INVALID_TRANSITION';
  END IF;

  -- jsonb_populate_record casts the value to the real column type (text / enum alike)
  UPDATE public.bookings
  SET status = (jsonb_populate_record(NULL::public.bookings, jsonb_build_object('status', new_status))).status,
      status_reason = NULLIF(reason, '')
  WHERE id = b.id;

  -- notify the member, in the member's own language
  IF b.user_id IS NOT NULL THEN
    SELECT COALESCE(NULLIF(preferred_locale, ''), 'ko') INTO loc FROM public.users WHERE id = b.user_id;
    IF loc IS NULL OR loc NOT IN ('ko', 'en', 'ja', 'zh') THEN loc := 'ko'; END IF;

    course_name := COALESCE(NULLIF(c.title ->> loc, ''), NULLIF(c.title ->> 'ko', ''), NULLIF(c.title ->> 'en', ''), '');
    when_text := b.selected_date::text || ' ' || left(b.selected_time::text, 5);

    IF new_status = 'confirmed' THEN
      note_title := CASE loc WHEN 'en' THEN 'Your booking is confirmed' WHEN 'ja' THEN '予約が確定しました'
                             WHEN 'zh' THEN '预约已确认' ELSE '예약이 확정되었어요' END;
      note_msg := course_name || ' (' || when_text || ') ' ||
                  CASE loc WHEN 'en' THEN 'is confirmed.' WHEN 'ja' THEN 'の予約が確定しました。'
                           WHEN 'zh' THEN '的预约已确认。' ELSE '예약이 확정되었습니다.' END;
    ELSIF new_status = 'rejected' THEN
      note_title := CASE loc WHEN 'en' THEN 'Your booking was declined' WHEN 'ja' THEN '予約が承認されませんでした'
                             WHEN 'zh' THEN '预约未获通过' ELSE '예약이 거절되었어요' END;
      note_msg := course_name || ' (' || when_text || ') ' ||
                  CASE loc WHEN 'en' THEN 'was declined. Reason: ' WHEN 'ja' THEN 'の予約は承認されませんでした。理由: '
                           WHEN 'zh' THEN '的预约未获通过。原因：' ELSE '예약이 거절되었습니다. 사유: ' END || reason;
    ELSE
      note_title := CASE loc WHEN 'en' THEN 'Your booking was cancelled by the studio'
                             WHEN 'ja' THEN 'スタジオにより予約がキャンセルされました'
                             WHEN 'zh' THEN '工坊已取消您的预约' ELSE '공방에서 예약을 취소했어요' END;
      note_msg := course_name || ' (' || when_text || ') ' ||
                  CASE loc WHEN 'en' THEN 'was cancelled by the studio.' WHEN 'ja' THEN 'の予約がスタジオによりキャンセルされました。'
                           WHEN 'zh' THEN '的预约已被工坊取消。' ELSE '예약이 공방에 의해 취소되었습니다.' END ||
                  CASE WHEN reason <> '' THEN
                    CASE loc WHEN 'en' THEN ' Reason: ' WHEN 'ja' THEN ' 理由: ' WHEN 'zh' THEN ' 原因：' ELSE ' 사유: ' END || reason
                  ELSE '' END;
    END IF;

    INSERT INTO public.notifications (user_id, title, message, link_url, is_read)
    VALUES (b.user_id, note_title, note_msg, '/my/bookings', false);
  END IF;

  RETURN json_build_object('status', new_status, 'reason', NULLIF(reason, ''));
END $$;

REVOKE ALL ON FUNCTION public.respond_booking(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_booking(uuid, text, text) TO authenticated;

-- 상태 변경은 이제 respond_booking() / cancel_booking() 으로만: 직접 UPDATE 정책 제거 (정책 없음 = 거부)
DROP POLICY IF EXISTS afm_bookings_update ON public.bookings;

NOTIFY pgrst, 'reload schema';
