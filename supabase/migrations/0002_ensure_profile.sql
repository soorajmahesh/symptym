-- Recreates a signed-in user's account and health rows if they're missing (for
-- example, deleted by hand in the dashboard), and returns their patient_id.
-- The client can't insert into these tables directly.
create function public.ensure_profile() returns uuid
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  insert into public.profiles (id) values (auth.uid()) on conflict (id) do nothing;
  select patient_id into pid from public.profiles where id = auth.uid();
  insert into public.health_profiles (patient_id) values (pid) on conflict (patient_id) do nothing;
  return pid;
end;
$$;

revoke execute on function public.ensure_profile() from public, anon;
grant execute on function public.ensure_profile() to authenticated;
