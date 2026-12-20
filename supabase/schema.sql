-- =========================================================
-- TTKT Hub — Schema cho Supabase Free Tier (Owner Lock + RBAC)
-- Dán toàn bộ nội dung này vào SQL Editor trên supabase.com và nhấn Run
-- =========================================================

-- 1. Bảng lưu hồ sơ thành viên, phân quyền RBAC & cờ chủ sở hữu duy nhất (is_owner)
create table if not exists public.ttkt_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'Member' check (role in ('Leader', 'Vice-Leader', 'Member', 'Viewer')),
  is_owner boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Nâng cấp an toàn nếu bảng đã tồn tại từ bản trước
alter table public.ttkt_profiles
  add column if not exists is_owner boolean not null default false;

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

-- 3. Hàm kiểm tra quyền SECURITY DEFINER (tránh đệ quy RLS & bảo mật search_path)
create or replace function public.is_ttkt_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.ttkt_profiles
    where id = auth.uid() and is_owner = true
  );
$$;

create or replace function public.is_ttkt_contributor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (
    exists (
      select 1 from public.ttkt_profiles
      where id = auth.uid() and role in ('Leader', 'Vice-Leader', 'Member')
    )
    or not exists (
      select 1 from public.ttkt_profiles
      where id = auth.uid()
    )
  );
$$;

-- 4. Trigger tự tạo profile khi có thành viên mới đăng ký
-- CHỈ email chủ sở hữu 'ducthien2006.work@gmail.com' mới được cấp is_owner = true & role = 'Leader'
create or replace function public.handle_new_ttkt_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  is_owner_email boolean;
begin
  is_owner_email := lower(coalesce(new.email, '')) in ('ducthien2006.work@gmail.com');

  insert into public.ttkt_profiles (id, full_name, role, is_owner, updated_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    case when is_owner_email then 'Leader' else 'Member' end,
    is_owner_email,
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

revoke execute on function public.handle_new_ttkt_user() from public, anon, authenticated;
revoke execute on function public.is_ttkt_owner() from public, anon;
revoke execute on function public.is_ttkt_contributor() from public, anon;
grant execute on function public.is_ttkt_owner() to authenticated;
grant execute on function public.is_ttkt_contributor() to authenticated;

-- Đảm bảo tài khoản owner đã đăng ký trước đó cũng được đánh dấu is_owner = true
update public.ttkt_profiles p
set is_owner = true, role = 'Leader'
from auth.users u
where p.id = u.id and lower(u.email) = 'ducthien2006.work@gmail.com';

-- 5. Bật Row Level Security (Khóa thao tác nhạy cảm cho riêng Owner)
alter table public.ttkt_profiles enable row level security;
alter table public.ttkt_programs enable row level security;

drop policy if exists "Authenticated users can read profiles" on public.ttkt_profiles;
create policy "Authenticated users can read profiles"
  on public.ttkt_profiles for select
  to authenticated using (true);

drop policy if exists "Users can upsert own profile" on public.ttkt_profiles;
create policy "Users can upsert own profile"
  on public.ttkt_profiles for insert
  to authenticated with check (auth.uid() = id and is_owner = false);

drop policy if exists "Leaders can update any profile role" on public.ttkt_profiles;
drop policy if exists "Only owner can update profile roles" on public.ttkt_profiles;
create policy "Only owner can update profile roles"
  on public.ttkt_profiles for update
  to authenticated
  using (public.is_ttkt_owner())
  with check (public.is_ttkt_owner());

drop policy if exists "Authenticated users can read programs" on public.ttkt_programs;
create policy "Authenticated users can read programs"
  on public.ttkt_programs for select
  to authenticated using (true);

drop policy if exists "Contributors can insert programs" on public.ttkt_programs;
create policy "Contributors can insert programs"
  on public.ttkt_programs for insert
  to authenticated with check (public.is_ttkt_contributor());

drop policy if exists "Contributors can update programs" on public.ttkt_programs;
create policy "Contributors can update programs"
  on public.ttkt_programs for update
  to authenticated
  using (public.is_ttkt_contributor())
  with check (public.is_ttkt_contributor());

drop policy if exists "Leaders can delete programs" on public.ttkt_programs;
drop policy if exists "Only owner can delete programs" on public.ttkt_programs;
create policy "Only owner can delete programs"
  on public.ttkt_programs for delete
  to authenticated
  using (public.is_ttkt_owner());

-- 6. Bật Realtime để mọi thành viên thấy cập nhật ngay lập tức
do $$
begin
  alter publication supabase_realtime add table public.ttkt_programs;
exception
  when duplicate_object then null;
end $$;
