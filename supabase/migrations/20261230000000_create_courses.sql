create table public.courses (
  id bigint generated always as identity primary key,
  name text not null,
  description text,
  ages text,
  days text,
  hours text,
  location text,
  monthly_price integer check (monthly_price >= 0),
  capacity integer not null check (capacity > 0),
  seats_taken integer not null default 0 check (seats_taken >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0
);
alter table public.courses enable row level security;
-- Only the server (Edge Functions) may access the table.
revoke all on public.courses from anon, authenticated;
