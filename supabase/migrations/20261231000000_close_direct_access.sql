-- Already covered for fresh databases by the first migration; kept for history.
revoke select on public.courses from anon, authenticated;
