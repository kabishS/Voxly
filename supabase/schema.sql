-- ============================================================================
-- Voxly — Supabase PostgreSQL + Storage Setup Script
-- Paste this entire script into Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

-- 1. Enable UUID generator
create extension if not exists pgcrypto;

-- 2. Main JSONB multi-tenant collection table
create table if not exists public.voxly_records (
  id uuid primary key default gen_random_uuid(),
  collection text not null,
  record_id text not null,
  business_id text,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (collection, record_id)
);

-- 3. Indexes for fast collection and tenant lookups
create index if not exists idx_voxly_records_collection
  on public.voxly_records (collection);

create index if not exists idx_voxly_records_business
  on public.voxly_records (collection, business_id);

-- 4. Auto-update updated_at timestamp on row updates
create or replace function public.set_voxly_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_voxly_records_updated_at on public.voxly_records;
create trigger trg_voxly_records_updated_at
  before update on public.voxly_records
  for each row
  execute function public.set_voxly_updated_at();

-- 5. Allow backend API access to voxly_records
alter table public.voxly_records enable row level security;
drop policy if exists "voxly_records_all" on public.voxly_records;
create policy "voxly_records_all"
  on public.voxly_records
  for all
  using (true)
  with check (true);

-- 6. Storage Bucket + access policy for Knowledge Base files (PDF, CSV, Excel)
insert into storage.buckets (id, name, public)
values ('voxly-uploads', 'voxly-uploads', false)
on conflict (id) do nothing;

drop policy if exists "voxly_uploads_all" on storage.objects;
create policy "voxly_uploads_all"
  on storage.objects
  for all
  using (bucket_id = 'voxly-uploads')
  with check (bucket_id = 'voxly-uploads');
