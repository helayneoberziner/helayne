-- Orcamentos da Helayne (montados com IA no painel /feca).
-- Rodar uma vez no SQL Editor do projeto Supabase (depois da 0003).
-- Tabelas: so admin le e escreve. O link publico le por funcao que devolve UMA proposta publicada, pelo slug (com sufixo aleatorio).

create table if not exists public.proposals (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  status text not null default 'draft' check (status in ('draft', 'published')),
  brand_name text not null check (char_length(brand_name) between 1 and 120),
  request text not null default '',
  content jsonb not null default '{}'::jsonb,
  total_value numeric(12,2),
  validity_days integer not null default 15 check (validity_days between 1 and 365),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists proposals_created_at_idx on public.proposals (created_at desc);
alter table public.proposals enable row level security;
revoke all on public.proposals from anon;

drop policy if exists "admin gerencia orcamentos" on public.proposals;
create policy "admin gerencia orcamentos" on public.proposals
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Tabela de precos da Helayne (texto livre): a IA usa de base. Nunca publica.
create table if not exists public.proposal_settings (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.proposal_settings enable row level security;
revoke all on public.proposal_settings from anon;

drop policy if exists "admin gerencia config de orcamentos" on public.proposal_settings;
create policy "admin gerencia config de orcamentos" on public.proposal_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Leitura publica: so orcamento publicado, sem o pedido original nem a justificativa interna de preco.
create or replace function public.get_proposal(_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'brand_name', brand_name,
    'content', content - 'price_rationale',
    'total_value', total_value,
    'published_at', published_at,
    'expires_at', published_at + make_interval(days => validity_days)
  )
  from public.proposals
  where slug = _slug and status = 'published'
  limit 1;
$$;
revoke all on function public.get_proposal(text) from public;
grant execute on function public.get_proposal(text) to anon, authenticated;
