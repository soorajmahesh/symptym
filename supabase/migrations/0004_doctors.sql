-- Doctors, the visit queue, and what doctors may see.
--
-- A doctor signs in by phone like a patient, then fills in their details. They
-- can't see any patient data until someone flips `verified` on in the
-- dashboard (after checking their license). Verified doctors see only patients
-- who have a consult in the queue, and change a consult only through the
-- start_visit / complete_visit functions.

create table public.doctors (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null default '',
  last_name text not null default '',
  specialty text,
  license_state text,
  license_number text,
  npi text,
  years int check (years between 0 and 70),
  photo_url text,
  onboarded boolean not null default false,
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.doctors enable row level security;
create policy "own doctor row" on public.doctors for select using (id = auth.uid());
create policy "update own doctor row" on public.doctors for update using (id = auth.uid()) with check (id = auth.uid());
-- Doctors edit their details but can't verify themselves.
revoke update on public.doctors from anon, authenticated;
grant update (first_name, last_name, specialty, license_state, license_number, npi, years, photo_url, onboarded, updated_at)
  on public.doctors to authenticated;

-- Creates the signed-in user's doctor row if needed and returns it.
create function public.ensure_doctor() returns public.doctors
language plpgsql security definer set search_path = '' as $$
declare d public.doctors;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  insert into public.doctors (id) values (auth.uid()) on conflict (id) do nothing;
  select * into d from public.doctors where id = auth.uid();
  return d;
end;
$$;
revoke execute on function public.ensure_doctor() from public, anon;
grant execute on function public.ensure_doctor() to authenticated;

create function public.is_verified_doctor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.doctors where id = auth.uid() and verified)
$$;

-- Queue fields on consults --------------------------------------------------------

alter table public.consults
  add column specialty text,
  add column urgency text,
  add column queue_status text not null default 'none' check (queue_status in ('none', 'waiting', 'in_visit', 'done')),
  add column queued_at timestamptz,
  add column doctor_id uuid references public.doctors (id);
create index on public.consults (queue_status, queued_at);

-- Patients join or leave the queue for their own consult.
create function public.join_queue(consult text, joining boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.consults
     set queue_status = case when joining then 'waiting' else 'none' end,
         queued_at = case when joining then now() else null end
   where id = consult and patient_id = public.my_patient_id() and queue_status in ('none', 'waiting');
end;
$$;
revoke execute on function public.join_queue(text, boolean) from public, anon;
grant execute on function public.join_queue(text, boolean) to authenticated;

-- Doctors take a waiting patient, then finish the visit with notes.
create function public.start_visit(consult text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_verified_doctor() then
    raise exception 'not a verified doctor';
  end if;
  update public.consults set queue_status = 'in_visit', doctor_id = auth.uid(), updated_at = now()
   where id = consult and queue_status = 'waiting';
end;
$$;

create function public.complete_visit(consult text, notes text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_verified_doctor() then
    raise exception 'not a verified doctor';
  end if;
  update public.consults
     set queue_status = 'done',
         status = 'completed',
         data = data || jsonb_build_object('status', 'completed', 'doctorNotes', notes),
         updated_at = now()
   where id = consult and doctor_id = auth.uid() and queue_status = 'in_visit';
end;
$$;
revoke execute on function public.start_visit(text), public.complete_visit(text, text) from public, anon;
grant execute on function public.start_visit(text), public.complete_visit(text, text) to authenticated;

-- What verified doctors can read ----------------------------------------------------

-- Patients who have a consult in the queue (waiting, in a visit, or done).
create function public.queued_patient(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_verified_doctor()
     and exists (select 1 from public.consults where patient_id = pid and queue_status <> 'none')
$$;

create policy "doctors read queued consults" on public.consults
  for select using (public.is_verified_doctor() and queue_status <> 'none');
create policy "doctors read queued patients" on public.profiles
  for select using (public.queued_patient(patient_id));
create policy "doctors read queued health" on public.health_profiles
  for select using (public.queued_patient(patient_id));
create policy "doctors read queued labs" on public.lab_reports
  for select using (public.queued_patient(patient_id));
create policy "doctors read queued wearables" on public.wearable_readings
  for select using (public.queued_patient(patient_id));
