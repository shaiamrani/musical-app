create table public.registrations (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id bigint not null references public.courses(id),
  participant_name text not null check (length(participant_name) between 2 and 80),
  participant_age text not null check (length(participant_age) between 1 and 30),
  is_adult boolean not null default false,
  contact_name text not null check (length(contact_name) between 2 and 80),
  contact_phone text not null check (contact_phone ~ '^[0-9+ -]{9,20}$'),
  contact_email text not null,
  medical_info text check (length(medical_info) <= 1000),
  emergency_alert text check (length(emergency_alert) <= 200),
  photo_consent boolean not null default false,
  consent_version text not null,
  status text not null check (status in ('registered','waitlist','cancelled')),
  created_at timestamptz not null default now()
);
alter table public.registrations enable row level security;
revoke all on public.registrations from anon, authenticated;
create index on public.registrations (course_id);
create index on public.registrations (user_id);
create unique index registrations_no_duplicates on public.registrations (user_id, course_id, lower(participant_name)) where status <> 'cancelled';

-- Seat allocation is atomic: the course row is locked while deciding.
create function public.register_participant(p_user uuid, p_course bigint, p jsonb)
returns text language plpgsql security invoker set search_path = '' as $$
declare c public.courses; s text;
begin
  select * into c from public.courses where id = p_course and is_active for update;
  if not found then raise exception 'course_not_found'; end if;
  s := case when c.seats_taken >= c.capacity
              or exists (select 1 from public.registrations where course_id = p_course and status = 'waitlist')
            then 'waitlist' else 'registered' end;
  insert into public.registrations (user_id, course_id, participant_name, participant_age, is_adult, contact_name, contact_phone, contact_email, medical_info, emergency_alert, photo_consent, consent_version, status)
  values (p_user, p_course, p->>'participantName', p->>'participantAge', (p->>'isAdult')::boolean, p->>'contactName', p->>'contactPhone', p->>'contactEmail',
          nullif(p->>'medicalInfo',''), nullif(p->>'emergencyAlert',''), (p->>'photoConsent')::boolean, p->>'consentVersion', s);
  if s = 'registered' then update public.courses set seats_taken = seats_taken + 1 where id = p_course; end if;
  return s;
end $$;

create function public.cancel_registration(p_user uuid, p_id bigint)
returns void language plpgsql security invoker set search_path = '' as $$
declare r public.registrations; v_course bigint;
begin
  select course_id into v_course from public.registrations where id = p_id and user_id = p_user;
  if not found then raise exception 'registration_not_found'; end if;
  perform 1 from public.courses where id = v_course for update;
  select * into r from public.registrations where id = p_id for update;
  if r.status = 'cancelled' then return; end if;
  update public.registrations set status = 'cancelled' where id = p_id;
  if r.status = 'registered' then update public.courses set seats_taken = greatest(seats_taken - 1, 0) where id = v_course; end if;
end $$;

revoke execute on function public.register_participant(uuid,bigint,jsonb), public.cancel_registration(uuid,bigint) from public, anon, authenticated;
grant execute on function public.register_participant(uuid,bigint,jsonb), public.cancel_registration(uuid,bigint) to service_role;
