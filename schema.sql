-- รันไฟล์นี้ใน Supabase > SQL Editor (ครั้งเดียว)

create table if not exists public.fiscal_years (
  year        int primary key,                 -- ปีงบประมาณ พ.ศ. เช่น 2570
  label       text not null,
  data        jsonb not null,                  -- รายการโครงการทั้งหมดของปีนั้น
  is_current  boolean not null default false,
  uploaded_at timestamptz not null default now()
);

create table if not exists public.progress (
  year        int  not null,
  item_id     text not null,
  status      text not null default 'todo' check (status in ('todo','doing','done','hold')),
  done_date   date,
  note        text,
  updated_by  uuid default auth.uid(),
  updated_at  timestamptz not null default now(),
  primary key (year, item_id)
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create or replace function public.is_admin() returns boolean
language sql security definer set search_path = public stable as
$$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

alter table public.fiscal_years enable row level security;
alter table public.progress     enable row level security;
alter table public.admins       enable row level security;

-- ทุกคนอ่านได้ (หน้าเว็บสาธารณะ) / เฉพาะ Admin เขียนได้
create policy "years read"   on public.fiscal_years for select using (true);
create policy "years write"  on public.fiscal_years for all    using (public.is_admin()) with check (public.is_admin());
create policy "prog read"    on public.progress     for select using (true);
create policy "prog write"   on public.progress     for all    using (public.is_admin()) with check (public.is_admin());
create policy "admin self"   on public.admins       for select using (user_id = auth.uid());

-- เพิ่มผู้ดูแลระบบ: สร้างผู้ใช้ที่ Authentication > Users ก่อน แล้วรัน (เปลี่ยนอีเมล)
-- insert into public.admins (user_id) select id from auth.users where email = 'admin@example.com';
