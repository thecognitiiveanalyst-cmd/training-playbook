create table if not exists public.user_integrations (
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  refresh_token text,
  access_token text,
  expires_at timestamptz,
  scopes text,
  cached_summary jsonb,
  cached_at timestamptz,
  status text not null default 'connected',
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);
alter table public.user_integrations enable row level security;
revoke all on table public.user_integrations from public, anon, authenticated;
grant all on table public.user_integrations to service_role;
