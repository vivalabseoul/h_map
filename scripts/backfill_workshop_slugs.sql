-- ==========================================================================
-- slug 가 비어 있는 공방에 읽기 쉬운 영구 주소(slug)를 채운다
--   예: "Lunant Studio" (id 5a3df5d8-...) -> lunant-studio-5a3df5d8
--   영문 이름이 없으면 studio-<id 앞 8자>
--
-- 왜: 상세 페이지 주소가 id 와 slug 두 가지로 열리면 검색엔진이 같은 페이지를 둘로 본다.
--     slug 가 있으면 id 로 들어온 방문자도 slug 주소로 자동 이동(영구 리다이렉트)한다.
--
-- 안전: slug 가 NULL 이거나 빈 값인 행만 바꾼다. 이미 slug 가 있는 공방은 건드리지 않는다.
-- Supabase SQL Editor 에서 실행. 여러 번 실행해도 안전.
-- ==========================================================================

-- 1) 바뀔 행을 먼저 확인 (읽기만 한다)
SELECT id, name ->> 'en' AS name_en, slug AS current_slug,
       COALESCE(NULLIF(trim(BOTH '-' FROM lower(regexp_replace(COALESCE(name ->> 'en', ''), '[^a-zA-Z0-9]+', '-', 'g'))), ''), 'studio')
         || '-' || left(replace(id::text, '-', ''), 8) AS new_slug
FROM public.workshops
WHERE slug IS NULL OR slug = '';

-- 2) 채우기
UPDATE public.workshops
SET slug = COALESCE(NULLIF(trim(BOTH '-' FROM lower(regexp_replace(COALESCE(name ->> 'en', ''), '[^a-zA-Z0-9]+', '-', 'g'))), ''), 'studio')
           || '-' || left(replace(id::text, '-', ''), 8)
WHERE slug IS NULL OR slug = '';
