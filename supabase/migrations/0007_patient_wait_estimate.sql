-- Patients see only an estimated wait, never the queue itself (their place in
-- line, how many others are waiting, or how many doctors are on). Doctors
-- still see the whole line for their specialty.

drop function public.queue_info(text);
create function public.queue_info(consult text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.consults;
  d public.doctors;
  ahead int;
  minutes_per_patient constant int := 8; -- rough, until there's real visit-length data
begin
  select * into c from public.consults where id = consult and patient_id = public.my_patient_id();
  if not found then
    return null;
  end if;
  select count(*) into ahead from public.consults o
   where o.queue_status = 'waiting' and o.id <> c.id and o.specialty is not distinct from c.specialty
     and (c.queue_status <> 'waiting'
          or public.urgency_rank(o.urgency) < public.urgency_rank(c.urgency)
          or (public.urgency_rank(o.urgency) = public.urgency_rank(c.urgency) and o.queued_at < c.queued_at));
  if c.doctor_id is not null then
    select * into d from public.doctors where id = c.doctor_id;
  end if;
  return jsonb_build_object(
    'status', c.queue_status,
    'specialty', c.specialty,
    'estimatedMinutes', (ahead + 1) * minutes_per_patient,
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
