-- ==========================================================================
-- 앱 푸시 알림: 기기 토큰 저장
--
-- 폰마다 FCM 이 주는 "배달 주소"(기기 토큰)를 로그인한 사용자와 묶어 저장한다.
-- 알림 자체는 기존 public.notifications 테이블에 쌓이고, 서버(/api/push)가 그 행이 생길 때
-- 이 토큰으로 푸시를 보낸다.
--
--  * 모두 "추가"만 한다: 기존 테이블, 정책, 예약/결제 로직은 건드리지 않는다.
--  * device_tokens 는 직접 읽고 쓸 수 없다(정책 없음). 앱은 아래 두 함수로만 등록/해제한다.
--    서버는 service_role 키로 읽는다(RLS 우회).
--  * 저장하는 것: 토큰, 사용자 id, 플랫폼, 시각. (기기 모델, IP 등은 저장하지 않는다)
--
-- Supabase SQL Editor 에서 통째로 실행. 여러 번 실행해도 안전.
-- ==========================================================================

CREATE TABLE IF NOT EXISTS public.device_tokens (
  token      text PRIMARY KEY CHECK (char_length(token) BETWEEN 20 AND 4096),
  user_id    uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  platform   text NOT NULL DEFAULT 'android' CHECK (platform IN ('android')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_device_tokens_user ON public.device_tokens (user_id);

ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
-- 정책을 일부러 만들지 않는다 (= 앱에서 직접 읽기/쓰기 거부)

-- --------------------------------------------------------------------------
-- 등록: 로그인한 사용자의 토큰으로 저장. 같은 폰에서 다른 계정으로 바꿔 로그인하면 토큰이 새 계정으로 옮겨간다
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.register_device_token(p_token text, p_platform text DEFAULT 'android')
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED'; END IF;
  IF p_token IS NULL OR char_length(p_token) NOT BETWEEN 20 AND 4096 OR p_platform <> 'android' THEN
    RAISE EXCEPTION 'INVALID_INPUT';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = uid AND COALESCE(disabled, false) = false) THEN
    RAISE EXCEPTION 'ACCOUNT_DISABLED';
  END IF;

  INSERT INTO public.device_tokens (token, user_id, platform)
  VALUES (p_token, uid, p_platform)
  ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, updated_at = now();

  -- one user rarely needs more than a handful of phones: keep the newest 10
  DELETE FROM public.device_tokens
  WHERE user_id = uid
    AND token NOT IN (
      SELECT token FROM public.device_tokens WHERE user_id = uid ORDER BY updated_at DESC LIMIT 10
    );
END $$;

-- --------------------------------------------------------------------------
-- 해제: 로그아웃 때 자기 토큰만 지운다
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.unregister_device_token(p_token text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  DELETE FROM public.device_tokens WHERE token = p_token AND user_id = auth.uid();
END $$;

REVOKE ALL ON FUNCTION public.register_device_token(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unregister_device_token(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_device_token(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unregister_device_token(text) TO authenticated;

NOTIFY pgrst, 'reload schema';

-- ==========================================================================
-- ROLLBACK (되돌리고 싶을 때만 실행)
-- ==========================================================================
-- DROP FUNCTION IF EXISTS public.unregister_device_token(text);
-- DROP FUNCTION IF EXISTS public.register_device_token(text, text);
-- DROP TABLE IF EXISTS public.device_tokens;
