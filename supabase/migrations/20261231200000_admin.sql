alter table public.courses
  add column teacher text,
  add column start_date date,
  add column end_date date,
  add column internal_notes text;

-- Manual (phone / Facebook) registrations have no user account.
alter table public.registrations alter column user_id drop not null;

create table public.admins (email text primary key check (email = lower(email)));
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
-- Add the admin's address directly in the database (not stored in this public repository):
-- insert into public.admins values ('admin@example.com');

-- Replace the sample counts with real ones, and never allow overbooking.
update public.courses c set seats_taken =
  (select count(*) from public.registrations r where r.course_id = c.id and r.status = 'registered');
alter table public.courses add constraint seats_within_capacity check (seats_taken <= capacity);

-- Approve a waitlisted child, move to another course, or cancel. Courses are locked while deciding.
create function public.admin_set_registration(p_id bigint, p_action text, p_course bigint default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare r public.registrations; c public.courses; v_from bigint; v_to bigint;
begin
  select course_id into v_from from public.registrations where id = p_id;
  if not found then raise exception 'registration_not_found'; end if;
  v_to := case when p_action = 'move' then p_course else v_from end;
  perform 1 from public.courses where id in (v_from, v_to) order by id for update;
  select * into r from public.registrations where id = p_id for update;
  if r.status = 'cancelled' or r.course_id <> v_from then raise exception 'registration_not_found'; end if;

  if p_action = 'cancel' then
    update public.registrations set status = 'cancelled' where id = p_id;
    if r.status = 'registered' then update public.courses set seats_taken = seats_taken - 1 where id = v_from; end if;
  elsif p_action in ('approve','move') then
    if p_action = 'approve' and r.status <> 'waitlist' then return; end if;
    if p_action = 'move' and v_to = v_from then return; end if;
    select * into c from public.courses where id = v_to;
    if not found then raise exception 'course_not_found'; end if;
    if c.seats_taken >= c.capacity then raise exception 'course_full'; end if;
    update public.registrations set status = 'registered', course_id = v_to where id = p_id;
    if r.status = 'registered' then update public.courses set seats_taken = seats_taken - 1 where id = v_from; end if;
    update public.courses set seats_taken = seats_taken + 1 where id = v_to;
  else
    raise exception 'unknown_action';
  end if;
end $$;
revoke execute on function public.admin_set_registration(bigint,text,bigint) from public, anon, authenticated;
grant execute on function public.admin_set_registration(bigint,text,bigint) to service_role;
