-- 学习工作台 · Supabase 建表脚本
-- 使用方法：登录 Supabase 控制台 → 你的项目 → SQL Editor → 粘贴本文件全部内容 → Run
-- 说明：单用户个人项目，使用 anon key + 宽松 RLS 策略（所有行归一个 profile 使用）。
--       数据离线优先存本地，本表仅用于多设备同步，按 updated_at 做 last-write-wins 合并。

create table if not exists profiles (
  id uuid primary key,
  name text,
  target_school text,
  target_major text,
  target_score int default 0,
  subjects jsonb,
  scores jsonb,
  weak_points jsonb,
  daily_minutes int default 180,
  exam_date text,
  rest_day int default 7,
  updated_at bigint default 0
);

create table if not exists core_tasks (
  id uuid primary key,
  profile_id uuid,
  title text,
  category text,
  est_min int default 60,
  priority int default 1,
  updated_at bigint default 0
);

create table if not exists tasks (
  id uuid primary key,
  profile_id uuid,
  date text,
  title text,
  category text,
  priority int default 1,
  core_id text,
  chapter_id text,
  chapter_stage text,
  q_type text,
  difficulty text,
  est_min int default 60,
  actual_min int default 0,
  done boolean default false,
  dropped boolean default false,
  "order" int default 0,
  updated_at bigint default 0
);

create table if not exists day_logs (
  id uuid primary key,
  profile_id uuid,
  date text,
  summary text,
  rating int default 0,
  stats jsonb,
  updated_at bigint default 0
);

create table if not exists events (
  id uuid primary key,
  profile_id uuid,
  date text,
  start text,
  "end" text,
  title text,
  type text,
  task_id uuid,
  color text,
  done boolean default false,
  updated_at bigint default 0
);

create table if not exists schedule (
  id uuid primary key,
  profile_id uuid,
  weekday int,
  start text,
  "end" text,
  name text,
  updated_at bigint default 0
);

create table if not exists app_state (
  key text primary key,
  profile_id uuid,
  value jsonb,
  updated_at bigint default 0
);

-- 兼容旧表：补齐新增列
alter table profiles add column if not exists scores jsonb;
alter table profiles add column if not exists weak_points jsonb;
alter table tasks alter column core_id type text using core_id::text;
alter table tasks add column if not exists chapter_id text;
alter table tasks add column if not exists chapter_stage text;
alter table tasks add column if not exists q_type text;
alter table tasks add column if not exists difficulty text;
alter table tasks add column if not exists actual_min int default 0;
alter table events add column if not exists task_id uuid;

-- 授权 Data API（anon 角色）访问各表（兼容 Supabase 新建项目默认关闭自动授权的情况）
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table
  profiles, core_tasks, tasks, day_logs, events, schedule, app_state
to anon, authenticated;

-- 宽松 RLS：个人项目可后续改用 auth.uid() 加固
alter table profiles enable row level security;
alter table core_tasks enable row level security;
alter table tasks enable row level security;
alter table day_logs enable row level security;
alter table events enable row level security;
alter table schedule enable row level security;
alter table app_state enable row level security;

drop policy if exists "anon_all_profiles" on profiles;
drop policy if exists "anon_all_core_tasks" on core_tasks;
drop policy if exists "anon_all_tasks" on tasks;
drop policy if exists "anon_all_day_logs" on day_logs;
drop policy if exists "anon_all_events" on events;
drop policy if exists "anon_all_schedule" on schedule;
drop policy if exists "anon_all_app_state" on app_state;

create policy "anon_all_profiles" on profiles for all using (true) with check (true);
create policy "anon_all_core_tasks" on core_tasks for all using (true) with check (true);
create policy "anon_all_tasks" on tasks for all using (true) with check (true);
create policy "anon_all_day_logs" on day_logs for all using (true) with check (true);
create policy "anon_all_events" on events for all using (true) with check (true);
create policy "anon_all_schedule" on schedule for all using (true) with check (true);
create policy "anon_all_app_state" on app_state for all using (true) with check (true);
