-- Weight is stored in pounds, matching what the app shows.
alter table public.health_profiles add column weight_lb numeric check (weight_lb between 4 and 1100);
update public.health_profiles set weight_lb = round(weight_kg * 2.20462, 1) where weight_kg is not null;
alter table public.health_profiles drop column weight_kg;
