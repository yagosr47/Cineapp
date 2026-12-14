-- EveryCine: execute no SQL Editor do Supabase antes de usar o painel.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  plan text not null default 'normal' check (plan in ('normal', 'pro')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  role text not null default 'user' check (role in ('admin', 'user')),
  created_at timestamptz not null default now()
);

-- Usado pelas policies administrativas sem recursão em profiles.
create or replace function public.is_everycine_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;

create or replace function public.handle_new_everycine_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(new.raw_user_meta_data ->> 'display_name', '')
  )
  on conflict (user_id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_everycine on auth.users;
create trigger on_auth_user_created_everycine
after insert on auth.users
for each row execute procedure public.handle_new_everycine_user();

alter table public.profiles enable row level security;
revoke all on public.profiles from anon;
grant select, update on public.profiles to authenticated;

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
  on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or public.is_everycine_admin());

drop policy if exists "Admins can update profiles" on public.profiles;
create policy "Admins can update profiles"
  on public.profiles for update to authenticated
  using (public.is_everycine_admin())
  with check (public.is_everycine_admin());

-- Para o primeiro admin, crie o usuário em Authentication > Users e rode
-- o UPDATE documentado no README com o UUID dele.
