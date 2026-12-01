-- 00: 확장 기능과 실행 이력 테이블
-- 다시 실행해도 안전하다.

create extension if not exists pgcrypto;
create extension if not exists pg_cron;
create extension if not exists pg_net;
-- Supabase Vault 는 클라우드 프로젝트에 기본으로 켜져 있다. 로컬에서도 켠다.
create extension if not exists supabase_vault with schema vault;

create table if not exists public.schema_history (
  filename text primary key,
  applied_at timestamptz not null default now()
);
alter table public.schema_history enable row level security;
-- 정책을 만들지 않으므로 anon/authenticated 는 읽을 수 없다. SQL Editor(postgres)로만 본다.

insert into public.schema_history (filename) values ('00-enable-extensions.sql')
on conflict (filename) do update set applied_at = now();
