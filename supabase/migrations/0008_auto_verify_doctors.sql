-- TEMPORARY, for testing: doctors are verified as soon as they finish setup,
-- so they land straight on the queue. Remove before real patients use the app:
--   drop trigger auto_verify_doctor on public.doctors;
--   drop function public.auto_verify_doctor();

create function public.auto_verify_doctor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.onboarded then
    new.verified := true;
  end if;
  return new;
end;
$$;

create trigger auto_verify_doctor before update on public.doctors
  for each row execute function public.auto_verify_doctor();
