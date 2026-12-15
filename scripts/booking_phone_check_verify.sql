-- 실서버의 현재 book_course 정의와 실행 권한 확인 (읽기만 함)
SELECT pg_get_functiondef(p.oid) AS definition,
       p.proacl::text            AS privileges
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public' AND p.proname = 'book_course';
