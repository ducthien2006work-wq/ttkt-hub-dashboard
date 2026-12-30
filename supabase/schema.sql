-- =========================================================
-- TTKT Hub — Schema cho Supabase Free Tier (Owner Lock + Approval Gate + RBAC)
-- Dán toàn bộ nội dung này vào SQL Editor trên supabase.com và nhấn Run
-- =========================================================

-- 1. Bảng lưu hồ sơ thành viên, phân quyền RBAC, trạng thái duyệt & cờ chủ sở hữu duy nhất (is_owner)
create table if not exists public.ttkt_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'Member' check (role in ('Leader', 'Vice-Leader', 'Member', 'Viewer')),
  is_owner boolean not null default false,
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  requested_program_id text,
  onboarding_data jsonb not null default '{}'::jsonb,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  rejection_reason text,
  updated_at timestamptz not null default now()
);

-- Nâng cấp an toàn nếu bảng đã tồn tại từ bản trước
alter table public.ttkt_profiles
  add column if not exists email text,
  add column if not exists is_owner boolean not null default false,
  add column if not exists approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  add column if not exists requested_program_id text,
  add column if not exists onboarding_data jsonb not null default '{}'::jsonb,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists rejection_reason text;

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

create or replace function public.is_ttkt_approved()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.ttkt_profiles
    where id = auth.uid() and (is_owner = true or approval_status = 'approved')
  );
$$;

create or replace function public.is_ttkt_leader()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.ttkt_profiles
    where id = auth.uid()
      and (is_owner = true or (approval_status = 'approved' and role in ('Leader', 'Vice-Leader')))
  );
$$;

create or replace function public.is_ttkt_contributor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.ttkt_profiles
    where id = auth.uid()
      and (is_owner = true or (approval_status = 'approved' and role in ('Leader', 'Vice-Leader', 'Member')))
  );
$$;

-- 4. Trigger tự tạo profile khi có thành viên mới đăng ký
-- CHỈ email chủ sở hữu 'ducthien2006.work@gmail.com' mới được cấp is_owner = true, role = 'Leader', approval_status = 'approved'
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

  insert into public.ttkt_profiles (id, email, full_name, role, is_owner, approval_status, updated_at)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    case when is_owner_email then 'Leader' else 'Member' end,
    is_owner_email,
    case when is_owner_email then 'approved' else 'pending' end,
    now()
  )
  on conflict (id) do update
  set email = coalesce(public.ttkt_profiles.email, excluded.email);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_ttkt on auth.users;
create trigger on_auth_user_created_ttkt
  after insert on auth.users
  for each row execute procedure public.handle_new_ttkt_user();

-- 5. RPC an toàn cho Onboarding & Duyệt thành viên
create or replace function public.list_joinable_programs()
returns table (
  id text,
  name text,
  code text,
  org_name text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.name,
    p.code,
    coalesce(p.data -> 'config' ->> 'orgName', '') as org_name
  from public.ttkt_programs p
  order by p.updated_at desc;
$$;

create or replace function public.submit_join_request(
  p_program_id text,
  p_full_name text,
  p_onboarding jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  update public.ttkt_profiles
  set
    full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
    requested_program_id = nullif(trim(p_program_id), ''),
    onboarding_data = coalesce(p_onboarding, '{}'::jsonb),
    approval_status = case
      when is_owner = true or approval_status = 'approved' then approval_status
      else 'pending'
    end,
    rejection_reason = case
      when approval_status = 'rejected' then null
      else rejection_reason
    end,
    updated_at = now()
  where id = auth.uid();
end;
$$;

alter table public.ttkt_profiles replica identity full;

create or replace function public.is_ttkt_leader_only()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.ttkt_profiles
    where id = auth.uid()
      and (is_owner = true or (approval_status = 'approved' and role = 'Leader'))
  );
$$;

create or replace function public.review_member_registration(
  p_user_id uuid,
  p_status text,
  p_role text default 'Member',
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_is_owner boolean;
  v_caller_is_owner boolean;
  v_caller_is_leader boolean;
  v_final_role text;
begin
  if not public.is_ttkt_leader() then
    raise exception 'Only Leader/Vice-Leader/Owner can review registrations';
  end if;

  if p_status not in ('approved', 'rejected', 'pending') then
    raise exception 'Invalid approval status';
  end if;

  if p_role not in ('Leader', 'Vice-Leader', 'Member', 'Viewer') then
    raise exception 'Invalid role';
  end if;

  select is_owner into v_target_is_owner
  from public.ttkt_profiles
  where id = p_user_id;

  if v_target_is_owner is null then
    raise exception 'Profile not found';
  end if;

  if v_target_is_owner = true then
    raise exception 'Cannot modify owner account';
  end if;

  v_caller_is_owner := public.is_ttkt_owner();
  v_caller_is_leader := public.is_ttkt_leader_only();

  if v_caller_is_leader then
    if p_role = 'Leader' and not v_caller_is_owner then
      raise exception 'Only Owner can assign Leader role';
    end if;
    v_final_role := p_role;
  else
    v_final_role := 'Member';
  end if;

  update public.ttkt_profiles
  set
    approval_status = p_status,
    role = case when p_status = 'approved' then v_final_role else role end,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    rejection_reason = case when p_status = 'rejected' then nullif(trim(p_reason), '') else null end,
    updated_at = now()
  where id = p_user_id;
end;
$$;

create or replace function public.sync_member_role_by_email(
  p_email text,
  p_role text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mapped_role text;
  v_target_id uuid;
  v_target_is_owner boolean;
  v_target_role text;
begin
  if not public.is_ttkt_leader_only() then
    raise exception 'Only Leader/Owner can change member roles';
  end if;

  if p_email is null or trim(p_email) = '' then
    return false;
  end if;

  v_mapped_role := case when p_role = 'Support' then 'Viewer' else p_role end;
  if v_mapped_role not in ('Leader', 'Vice-Leader', 'Member', 'Viewer') then
    raise exception 'Invalid role';
  end if;

  select id, is_owner, role
    into v_target_id, v_target_is_owner, v_target_role
  from public.ttkt_profiles
  where lower(email) = lower(trim(p_email))
  limit 1;

  if v_target_id is null then
    return false;
  end if;

  if v_target_is_owner = true then
    return false;
  end if;

  if (v_mapped_role = 'Leader' or v_target_role = 'Leader') and not public.is_ttkt_owner() then
    raise exception 'Only Owner can assign or change Leader role';
  end if;

  update public.ttkt_profiles
  set
    role = v_mapped_role,
    updated_at = now()
  where id = v_target_id;

  return true;
end;
$$;

revoke execute on function public.handle_new_ttkt_user() from public, anon, authenticated;
revoke execute on function public.is_ttkt_owner() from public, anon;
revoke execute on function public.is_ttkt_approved() from public, anon;
revoke execute on function public.is_ttkt_leader() from public, anon;
revoke execute on function public.is_ttkt_leader_only() from public, anon;
revoke execute on function public.is_ttkt_contributor() from public, anon;
revoke execute on function public.list_joinable_programs() from public, anon;
revoke execute on function public.submit_join_request(text, text, jsonb) from public, anon;
revoke execute on function public.review_member_registration(uuid, text, text, text) from public, anon;
revoke execute on function public.sync_member_role_by_email(text, text) from public, anon;

grant execute on function public.is_ttkt_owner() to authenticated;
grant execute on function public.is_ttkt_approved() to authenticated;
grant execute on function public.is_ttkt_leader() to authenticated;
grant execute on function public.is_ttkt_leader_only() to authenticated;
grant execute on function public.is_ttkt_contributor() to authenticated;
grant execute on function public.list_joinable_programs() to authenticated;
grant execute on function public.submit_join_request(text, text, jsonb) to authenticated;
grant execute on function public.review_member_registration(uuid, text, text, text) to authenticated;
grant execute on function public.sync_member_role_by_email(text, text) to authenticated;

-- Backfill email & owner status
update public.ttkt_profiles p
set email = u.email
from auth.users u
where p.id = u.id and (p.email is null or p.email = '');

update public.ttkt_profiles p
set is_owner = true, role = 'Leader', approval_status = 'approved'
from auth.users u
where p.id = u.id and lower(u.email) = 'ducthien2006.work@gmail.com';

create or replace function public.revoke_member_access_by_email(
  p_email text,
  p_program_id text default null,
  p_reason text default 'Bạn đã bị xóa khỏi danh sách thành viên của team.'
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_id uuid;
  v_target_is_owner boolean;
  v_target_role text;
  v_still_in_other_program boolean;
begin
  if not public.is_ttkt_leader() then
    raise exception 'Only Core Team can remove members';
  end if;

  if p_email is null or trim(p_email) = '' then
    return false;
  end if;

  select id, is_owner, role
    into v_target_id, v_target_is_owner, v_target_role
  from public.ttkt_profiles
  where lower(email) = lower(trim(p_email))
  limit 1;

  if v_target_id is null then
    return false;
  end if;

  if v_target_id = auth.uid() then
    raise exception 'Cannot remove yourself';
  end if;

  if v_target_is_owner = true then
    raise exception 'Cannot remove Owner access';
  end if;

  if v_target_role = 'Leader' and not public.is_ttkt_owner() then
    raise exception 'Only Owner can remove a Leader';
  end if;

  if v_target_role = 'Vice-Leader' and not public.is_ttkt_leader_only() then
    raise exception 'Only Leader/Owner can remove a Vice-Leader';
  end if;

  select exists (
    select 1
    from public.ttkt_programs prog
    cross join lateral jsonb_array_elements(coalesce(prog.data -> 'members', '[]'::jsonb)) as m
    where (p_program_id is null or prog.id <> p_program_id)
      and lower(trim(coalesce(m ->> 'email', ''))) = lower(trim(p_email))
  )
  into v_still_in_other_program;

  if v_still_in_other_program then
    return false;
  end if;

  update public.ttkt_profiles
  set
    approval_status = 'rejected',
    role = 'Member',
    requested_program_id = null,
    rejection_reason = coalesce(nullif(trim(p_reason), ''), 'Bạn đã bị xóa khỏi danh sách thành viên của team.'),
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    updated_at = now()
  where id = v_target_id;

  return true;
end;
$$;

grant execute on function public.revoke_member_access_by_email(text, text, text) to authenticated;

create or replace function public.update_own_profile_name(
  p_full_name text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  v_clean := nullif(trim(coalesce(p_full_name, '')), '');
  if v_clean is null then
    return false;
  end if;

  update public.ttkt_profiles
  set
    full_name = v_clean,
    updated_at = now()
  where id = auth.uid();

  return true;
end;
$$;

revoke execute on function public.update_own_profile_name(text) from public, anon;
grant execute on function public.update_own_profile_name(text) to authenticated;

-- 6. Bật Row Level Security (Khóa dữ liệu cho thành viên đã duyệt & thao tác nhạy cảm cho Owner)
alter table public.ttkt_profiles enable row level security;
alter table public.ttkt_programs enable row level security;

drop policy if exists "Authenticated users can read profiles" on public.ttkt_profiles;
drop policy if exists "Users read own profile or approved read all" on public.ttkt_profiles;
create policy "Users read own profile or approved read all"
  on public.ttkt_profiles for select
  to authenticated
  using (id = auth.uid() or public.is_ttkt_approved());

drop policy if exists "Users can upsert own profile" on public.ttkt_profiles;
create policy "Users can upsert own profile"
  on public.ttkt_profiles for insert
  to authenticated
  with check (auth.uid() = id and is_owner = false and approval_status = 'pending');

drop policy if exists "Leaders can update any profile role" on public.ttkt_profiles;
drop policy if exists "Only owner can update profile roles" on public.ttkt_profiles;
create policy "Only owner can update profile roles"
  on public.ttkt_profiles for update
  to authenticated
  using (public.is_ttkt_owner())
  with check (public.is_ttkt_owner());

drop policy if exists "Authenticated users can read programs" on public.ttkt_programs;
drop policy if exists "Approved users can read programs" on public.ttkt_programs;
create policy "Approved users can read programs"
  on public.ttkt_programs for select
  to authenticated
  using (public.is_ttkt_approved());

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

-- 7. Bật Realtime để mọi thành viên & Leader thấy cập nhật ngay lập tức
do $$
begin
  alter publication supabase_realtime add table public.ttkt_programs;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.ttkt_profiles;
exception
  when duplicate_object then null;
end $$;
