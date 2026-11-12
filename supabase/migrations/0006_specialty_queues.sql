-- One queue per specialty. Triage picks the kind of doctor a patient needs; the
-- patient waits in that specialty's line, and only doctors of that specialty
-- see them and can start their visit. Within a line, more urgent patients go
-- first, then whoever has waited longest.

create function public.my_doctor_specialty() returns text
language sql stable security definer set search_path = '' as $$
  select specialty from public.doctors where id = auth.uid() and verified
$$;
revoke execute on function public.my_doctor_specialty() from public, anon;
grant execute on function public.my_doctor_specialty() to authenticated;

create function public.urgency_rank(urgency text) returns int
language sql immutable set search_path = '' as $$
  select case urgency when 'emergency' then 0 when 'urgent' then 1 when 'routine' then 2 when 'self_care' then 3 else 2 end
$$;

-- Doctors read only their specialty's line, plus visits they're running.
drop policy "doctors read queued consults" on public.consults;
create policy "doctors read their specialty's queue" on public.consults
  for select using (
    public.is_verified_doctor() and queue_status <> 'none'
    and (specialty = public.my_doctor_specialty() or doctor_id = auth.uid())
  );

create or replace function public.queued_patient(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_verified_doctor()
     and exists (select 1 from public.consults
                  where patient_id = pid and queue_status <> 'none'
                    and (specialty = public.my_doctor_specialty() or doctor_id = auth.uid()))
$$;

create or replace function public.start_visit(consult text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_verified_doctor() then
    raise exception 'not a verified doctor';
  end if;
  update public.consults set queue_status = 'in_visit', doctor_id = auth.uid(), updated_at = now()
   where id = consult and queue_status = 'waiting' and specialty = public.my_doctor_specialty();
  if not found then
    raise exception 'patient is not waiting in your specialty';
  end if;
end;
$$;

-- The patient's place in their specialty's line, and how many doctors of that
-- specialty can see them.
create or replace function public.queue_info(consult text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.consults;
  d public.doctors;
begin
  select * into c from public.consults where id = consult and patient_id = public.my_patient_id();
  if not found then
    return null;
  end if;
  if c.doctor_id is not null then
    select * into d from public.doctors where id = c.doctor_id;
  end if;
  return jsonb_build_object(
    'status', c.queue_status,
    'specialty', c.specialty,
    'queuedAt', c.queued_at,
    'ahead', (select count(*) from public.consults o
               where o.queue_status = 'waiting' and o.id <> c.id and o.specialty is not distinct from c.specialty
                 and (public.urgency_rank(o.urgency) < public.urgency_rank(c.urgency)
                      or (public.urgency_rank(o.urgency) = public.urgency_rank(c.urgency) and o.queued_at < c.queued_at))),
    'waiting', (select count(*) from public.consults o
                 where o.queue_status = 'waiting' and o.specialty is not distinct from c.specialty),
    'doctors', (select count(*) from public.doctors x where x.verified and x.specialty is not distinct from c.specialty),
    'doctor', case when d.id is null then null else jsonb_build_object(
      'id', d.id,
      'name', trim('Dr. ' || d.first_name || ' ' || d.last_name),
      'specialty', d.specialty,
      'years', d.years,
      'photoUrl', d.photo_url) end
  );
end;
$$;
