-- Live visits: the patient's place in the queue, the video call's signaling
-- channel, and the doctor's notes and prescription at the end of the visit.

-- The patient's view of their own consult in the queue. Patients can't read
-- other consults or the doctors table, so this returns just what the waiting
-- screen needs: status, how many are ahead, and who is seeing them.
create function public.queue_info(consult text) returns jsonb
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
    'queuedAt', c.queued_at,
    'ahead', (select count(*) from public.consults o
               where o.queue_status = 'waiting' and o.queued_at < c.queued_at
                 and coalesce(o.specialty, '') = coalesce(c.specialty, '')),
    'waiting', (select count(*) from public.consults o
                 where o.queue_status = 'waiting' and coalesce(o.specialty, '') = coalesce(c.specialty, '')),
    'doctor', case when d.id is null then null else jsonb_build_object(
      'id', d.id,
      'name', trim('Dr. ' || d.first_name || ' ' || d.last_name),
      'specialty', d.specialty,
      'years', d.years,
      'photoUrl', d.photo_url) end
  );
end;
$$;
revoke execute on function public.queue_info(text) from public, anon;
grant execute on function public.queue_info(text) to authenticated;

-- The doctor finishes the visit: notes, and the prescription they signed (if
-- any), which lands in the patient's prescriptions.
drop function public.complete_visit(text, text);
create function public.complete_visit(consult text, notes text, rx jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.consults;
  d public.doctors;
  doctor jsonb;
begin
  if not public.is_verified_doctor() then
    raise exception 'not a verified doctor';
  end if;
  select * into c from public.consults where id = consult and doctor_id = auth.uid() and queue_status = 'in_visit';
  if not found then
    raise exception 'not your visit';
  end if;
  select * into d from public.doctors where id = auth.uid();
  doctor := jsonb_build_object('id', d.id, 'name', trim('Dr. ' || d.first_name || ' ' || d.last_name),
                               'specialty', coalesce(d.specialty, c.specialty, ''), 'rating', 5, 'years', coalesce(d.years, 0));
  if rx is not null then
    rx := rx || jsonb_build_object('consultId', consult, 'doctorName', doctor->>'name');
    insert into public.prescriptions (id, patient_id, consult_id, data) values (rx->>'id', c.patient_id, consult, rx);
  end if;
  update public.consults
     set queue_status = 'done',
         status = 'completed',
         data = data || jsonb_strip_nulls(jsonb_build_object('status', 'completed', 'doctorNotes', notes, 'doctor', doctor, 'prescriptionId', rx->>'id')),
         updated_at = now()
   where id = consult;
end;
$$;
revoke execute on function public.complete_visit(text, text, jsonb) from public, anon;
grant execute on function public.complete_visit(text, text, jsonb) to authenticated;

-- The patient's phone uploads the whole consult whenever it changes. Once the
-- doctor has finished, keep what the doctor wrote even if an older copy from
-- the phone arrives afterwards.
create function public.keep_visit_outcome() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.data ? 'doctorNotes' then
    new.status := old.status;
    new.data := new.data || jsonb_strip_nulls(jsonb_build_object(
      'status', old.data->'status', 'doctorNotes', old.data->'doctorNotes',
      'doctor', old.data->'doctor', 'prescriptionId', old.data->'prescriptionId'));
  end if;
  return new;
end;
$$;
create trigger keep_visit_outcome before update on public.consults
  for each row execute function public.keep_visit_outcome();

-- Live updates: the patient's waiting screen and the doctors' queue listen for
-- consult changes (row-level security still decides who receives which rows).
alter publication supabase_realtime add table public.consults;

-- Video call signaling ---------------------------------------------------------

-- Each visit's call uses the private channel "visit:<consult id>". Only that
-- consult's patient and the doctor seeing them may join it.
create function public.visit_member(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.consults c
     where topic = 'visit:' || c.id
       and c.queue_status = 'in_visit'
       and (c.patient_id = public.my_patient_id() or c.doctor_id = auth.uid())
  )
$$;
revoke execute on function public.visit_member(text) from public, anon;
grant execute on function public.visit_member(text) to authenticated;

create policy "visit members receive call signals" on realtime.messages
  for select to authenticated
  using (realtime.messages.extension = 'broadcast' and public.visit_member((select realtime.topic())));
create policy "visit members send call signals" on realtime.messages
  for insert to authenticated
  with check (realtime.messages.extension = 'broadcast' and public.visit_member((select realtime.topic())));
