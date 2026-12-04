-- Guerreiro Grappling calendar schema
-- Run this entire file in Supabase Dashboard > SQL Editor.
-- Times are stored as South African local wall-clock times (Africa/Johannesburg).

create extension if not exists pgcrypto;

create table if not exists public.class_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  colour text not null default '#2563eb',
  created_at timestamptz not null default now()
);

create table if not exists public.class_series (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category_id uuid not null references public.class_categories(id),
  weekday smallint not null check (weekday between 0 and 6), -- Sunday=0
  start_date date not null default date '2024-01-01',
  end_date date,
  start_time time not null,
  end_time time not null,
  instructor text,
  location text not null default 'Guerreiro Grappling',
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_class_time check (end_time > start_time),
  constraint valid_series_dates check (end_date is null or end_date >= start_date)
);

create table if not exists public.class_exceptions (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references public.class_series(id) on delete cascade,
  occurrence_date date not null,
  status text not null default 'cancelled' check (status in ('cancelled','modified')),
  title text,
  start_at timestamptz,
  end_at timestamptz,
  reason text,
  created_at timestamptz not null default now(),
  unique(series_id, occurrence_date),
  constraint valid_modified_occurrence check (status <> 'modified' or (start_at is not null and end_at is not null and end_at > start_at))
);

-- Upgrade existing installations created before occurrence editing was added.
alter table public.class_exceptions drop constraint if exists class_exceptions_status_check;
alter table public.class_exceptions add constraint class_exceptions_status_check check (status in ('cancelled','modified'));
alter table public.class_exceptions add column if not exists title text;
alter table public.class_exceptions add column if not exists start_at timestamptz;
alter table public.class_exceptions add column if not exists end_at timestamptz;

create table if not exists public.gym_closures (
  id uuid primary key default gen_random_uuid(),
  start_date date not null,
  end_date date not null,
  reason text not null default 'Gym closed',
  created_at timestamptz not null default now(),
  constraint valid_gym_closure_dates check (end_date >= start_date)
);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_calendar_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;

alter table public.class_categories enable row level security;
alter table public.class_series enable row level security;
alter table public.class_exceptions enable row level security;
alter table public.admin_users enable row level security;
alter table public.gym_closures enable row level security;

drop policy if exists "Public can read categories" on public.class_categories;
create policy "Public can read categories"
on public.class_categories for select to anon, authenticated using (true);

drop policy if exists "Admins manage categories" on public.class_categories;
create policy "Admins manage categories"
on public.class_categories for all to authenticated
using (public.is_calendar_admin()) with check (public.is_calendar_admin());

drop policy if exists "Public can read active classes" on public.class_series;
create policy "Public can read active classes"
on public.class_series for select to anon, authenticated using (is_active = true or public.is_calendar_admin());

drop policy if exists "Admins manage classes" on public.class_series;
create policy "Admins manage classes"
on public.class_series for all to authenticated
using (public.is_calendar_admin()) with check (public.is_calendar_admin());

drop policy if exists "Public can read exceptions" on public.class_exceptions;
create policy "Public can read exceptions"
on public.class_exceptions for select to anon, authenticated using (true);

drop policy if exists "Admins manage exceptions" on public.class_exceptions;
create policy "Admins manage exceptions"
on public.class_exceptions for all to authenticated
using (public.is_calendar_admin()) with check (public.is_calendar_admin());

drop policy if exists "Admins can read admin list" on public.admin_users;
create policy "Admins can read admin list"
on public.admin_users for select to authenticated using (public.is_calendar_admin());

drop policy if exists "Public can read gym closures" on public.gym_closures;
create policy "Public can read gym closures"
on public.gym_closures for select to anon, authenticated using (true);

drop policy if exists "Admins manage gym closures" on public.gym_closures;
create policy "Admins manage gym closures"
on public.gym_closures for all to authenticated
using (public.is_calendar_admin()) with check (public.is_calendar_admin());

-- Seed categories. Safe to re-run.
insert into public.class_categories (slug, name, colour) values
  ('adult-bjj', 'Adult BJJ', '#2563eb'),
  ('adult-competition', 'Adult Competition Classes', '#d4af37'),
  ('junior-bjj', 'Junior BJJ', '#16a34a'),
  ('tiny-kids', 'Tiny Kids', '#0d9488'),
  ('mma', 'MMA', '#dc2626'),
  ('kickboxing', 'Kickboxing', '#ea580c'),
  ('mma-kb-sparring', 'MMA / KB Sparring', '#9333ea'),
  ('ladies', 'Ladies Only', '#db2777'),
  ('open-mat', 'Open Mat', '#64748b')
on conflict (slug) do update set name = excluded.name, colour = excluded.colour;

-- Seed the 19 weekly sessions once. The unique seed marker is the title/day/time tuple.
with seeded(title, slug, weekday, start_time, end_time) as (
  values
    ('Adults No-Gi', 'adult-bjj', 1, time '12:00', time '13:00'),
    ('Juniors Gi', 'junior-bjj', 1, time '16:30', time '17:30'),
    ('Adults No-Gi', 'adult-bjj', 1, time '18:30', time '19:30'),
    ('Juniors No-Gi', 'junior-bjj', 2, time '16:30', time '17:30'),
    ('MMA', 'mma', 2, time '17:30', time '18:30'),
    ('Adults Gi', 'adult-bjj', 2, time '18:30', time '19:30'),
    ('Kickboxing', 'kickboxing', 2, time '18:30', time '19:30'),
    ('Tiny Kids', 'tiny-kids', 3, time '13:30', time '14:10'),
    ('Juniors Gi', 'junior-bjj', 3, time '16:30', time '17:30'),
    ('MMA / KB Sparring', 'mma-kb-sparring', 3, time '17:30', time '18:30'),
    ('Adults No-Gi', 'adult-bjj', 3, time '18:30', time '19:30'),
    ('Juniors No-Gi', 'junior-bjj', 4, time '16:30', time '17:30'),
    ('Adults Gi', 'adult-bjj', 4, time '18:30', time '19:30'),
    ('Kickboxing', 'kickboxing', 4, time '18:30', time '19:30'),
    ('Adults Gi', 'adult-bjj', 5, time '12:00', time '13:00'),
    ('Ladies Only', 'ladies', 5, time '18:00', time '19:00'),
    ('Juniors No-Gi', 'junior-bjj', 6, time '08:30', time '09:30'),
    ('Tiny Kids', 'tiny-kids', 6, time '09:30', time '10:10'),
    ('Open Mat', 'open-mat', 6, time '10:15', time '11:30')
)
insert into public.class_series (title, category_id, weekday, start_date, start_time, end_time, location)
select s.title, c.id, s.weekday, date '2024-01-01', s.start_time, s.end_time, 'Guerreiro Grappling'
from seeded s
join public.class_categories c on c.slug = s.slug
where not exists (
  select 1 from public.class_series existing
  where existing.title = s.title
    and existing.weekday = s.weekday
    and existing.start_time = s.start_time
    and existing.end_time = s.end_time
);

-- After creating your administrator through Supabase Authentication > Users,
-- grant access by running the following with your actual login email:
-- insert into public.admin_users (user_id)
-- select id from auth.users where email = 'YOUR-LOGIN-EMAIL'
-- on conflict (user_id) do nothing;


-- Explicit privileges for the gym closure feature.
grant select on public.gym_closures to anon, authenticated;
grant insert, update, delete on public.gym_closures to authenticated;
