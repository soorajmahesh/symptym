-- Symptym's schema.
-- the stuff written needs to be edited before submission, there maybe TYPOS
-- Account data (profiles) and clinical data (everything keyed by patient_id) are
-- separate: health tables never hold a name or phone number, and are linked to
-- the account only through profiles.patient_id. Row-level security limits every
-- table to the signed-in user's own rows.

-- Account --------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  patient_id uuid not null unique default gen_random_uuid(),
  first_name text not null default '',
  last_name text not null default '',
  address text not null default '',
  onboarded boolean not null default false,
  insurance jsonb,
  updated_at timestamptz not null default now()
);

-- Health -------------------------------------------------------------------

create table public.health_profiles (
  patient_id uuid primary key references public.profiles (patient_id) on delete cascade,
  age int check (age between 0 and 130),
  gender text not null default '',
  height_cm numeric check (height_cm between 30 and 300),
  weight_kg numeric check (weight_kg between 2 and 500),
  conditions text[] not null default '{}',
  allergies text[] not null default '{}',
  medications text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.lab_reports (
  id text primary key,
  patient_id uuid not null references public.profiles (patient_id) on delete cascade,
  name text not null,
  report_date text not null,
  file_name text,
  summary text not null,
  highlights jsonb not null default '[]',
  created_at timestamptz not null default now()
);

-- One row per sync, so the doctor can see trends; the app shows the latest.
create table public.wearable_readings (
  id bigint generated always as identity primary key,
  patient_id uuid not null references public.profiles (patient_id) on delete cascade,
  source text not null,
  synced_at timestamptz not null,
  heart_rate numeric,
  resting_heart_rate numeric,
  steps numeric,
  sleep_hours numeric,
  spo2 numeric,
  hrv numeric
);
create index on public.wearable_readings (patient_id, synced_at desc);

-- Consults, prescriptions and orders keep the app's own shape as JSON for now.
create table public.consults (
  id text primary key,
  patient_id uuid not null references public.profiles (patient_id) on delete cascade,
  status text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.prescriptions (
  id text primary key,
  patient_id uuid not null references public.profiles (patient_id) on delete cascade,
  consult_id text not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);

create table public.orders (
  id text primary key,
  patient_id uuid not null references public.profiles (patient_id) on delete cascade,
  prescription_id text not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);

-- New sign-ups get an account row and an empty health record --------------------

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  insert into public.profiles (id) values (new.id) returning patient_id into pid;
  insert into public.health_profiles (patient_id) values (pid);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Row-level security -------------------------------------------------------------

create function public.my_patient_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select patient_id from public.profiles where id = auth.uid()
$$;

alter table public.profiles enable row level security;
create policy "own account" on public.profiles
  for select using (id = auth.uid());
create policy "update own account" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

alter table public.health_profiles enable row level security;
create policy "own health profile" on public.health_profiles
  for select using (patient_id = public.my_patient_id());
create policy "update own health profile" on public.health_profiles
  for update using (patient_id = public.my_patient_id()) with check (patient_id = public.my_patient_id());

do $$
declare t text;
begin
  foreach t in array array['lab_reports', 'wearable_readings', 'consults', 'prescriptions', 'orders'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all using (patient_id = public.my_patient_id()) with check (patient_id = public.my_patient_id())', t);
  end loop;
end;
$$;

-- The client can edit account fields but never re-point patient_id.
revoke update on public.profiles from anon, authenticated;
grant update (first_name, last_name, address, onboarded, insurance, updated_at) on public.profiles to authenticated;
