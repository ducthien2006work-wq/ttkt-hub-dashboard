-- =========================================================
-- TTKT Hub — Schema cho Supabase Free Tier (Có RBAC Profiles)
-- Dán toàn bộ nội dung này vào SQL Editor trên supabase.com và nhấn Run
-- =========================================================

-- 1. Bảng lưu hồ sơ thành viên & phân quyền RBAC
create table if not exists public.ttkt_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'Member' check (role in ('Leader', 'Vice-Leader', 'Member', 'Viewer')),
  updated_at timestamptz not null default now()
);

-- 2. Bảng chính lưu từng chương trình (multi-program JSONB document)
create table if not exists public.ttkt_programs (
  id text primary key,
  name text not null,
  code text not null,
  data jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_ttkt_programs_updated_at on public.ttkt_programs(updated_at desc);

-- 3. Trigger tự tạo profile khi có thành viên mới đăng ký
-- Người đầu tiên đăng ký tự động trở thành 'Leader', các thành viên sau là 'Member'
create or replace function public.handle_new_ttkt_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  existing_count int;
  assigned_role text;
begin
  select count(*) into existing_count from public.ttkt_profiles;
  if existing_count = 0 then
    assigned_role := 'Leader';
  else
    assigned_role := 'Member';
  end if;

  insert into public.ttkt_profiles (id, full_name, role, updated_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    assigned_role,
    now()
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_ttkt on auth.users;
create trigger on_auth_user_created_ttkt
  after insert on auth.users
  for each row execute procedure public.handle_new_ttkt_user();

-- 4. Bật Row Level Security
alter table public.ttkt_profiles enable row level security;
alter table public.ttkt_programs enable row level security;

drop policy if exists "Authenticated users can read profiles" on public.ttkt_profiles;
create policy "Authenticated users can read profiles"
  on public.ttkt_profiles for select
  to authenticated using (true);

drop policy if exists "Users can upsert own profile" on public.ttkt_profiles;
create policy "Users can upsert own profile"
  on public.ttkt_profiles for insert
  to authenticated with check (auth.uid() = id);

drop policy if exists "Leaders can update any profile role" on public.ttkt_profiles;
create policy "Leaders can update any profile role"
  on public.ttkt_profiles for update
  to authenticated
  using (
    exists (
      select 1 from public.ttkt_profiles p
      where p.id = auth.uid() and p.role = 'Leader'
    )
  )
  with check (true);

drop policy if exists "Authenticated users can read programs" on public.ttkt_programs;
create policy "Authenticated users can read programs"
  on public.ttkt_programs for select
  to authenticated using (true);

drop policy if exists "Contributors can insert programs" on public.ttkt_programs;
create policy "Contributors can insert programs"
  on public.ttkt_programs for insert
  to authenticated with check (
    exists (
      select 1 from public.ttkt_profiles p
      where p.id = auth.uid() and p.role in ('Leader', 'Vice-Leader', 'Member')
    )
    or not exists (select 1 from public.ttkt_profiles where id = auth.uid())
  );

drop policy if exists "Contributors can update programs" on public.ttkt_programs;
create policy "Contributors can update programs"
  on public.ttkt_programs for update
  to authenticated
  using (
    exists (
      select 1 from public.ttkt_profiles p
      where p.id = auth.uid() and p.role in ('Leader', 'Vice-Leader', 'Member')
    )
    or not exists (select 1 from public.ttkt_profiles where id = auth.uid())
  )
  with check (true);

drop policy if exists "Leaders can delete programs" on public.ttkt_programs;
create policy "Leaders can delete programs"
  on public.ttkt_programs for delete
  to authenticated
  using (
    exists (
      select 1 from public.ttkt_profiles p
      where p.id = auth.uid() and p.role = 'Leader'
    )
  );

-- 5. Bật Realtime để mọi thành viên thấy cập nhật ngay lập tức
do $$
begin
  alter publication supabase_realtime add table public.ttkt_programs;
exception
  when duplicate_object then null;
end $$;
