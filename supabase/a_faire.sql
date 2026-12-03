-- Liste « À faire » du coach (onglet Aujourd'hui de l'app). RLS : coach seul. 03/12/2026.
create table if not exists public.a_faire (
  id text primary key,
  onglet text not null default 'aujourdhui' check (onglet in ('aujourdhui','discussion','bilans','finances','eleves')),
  titre text not null,
  contexte text,
  reco text,
  options jsonb not null default '[]'::jsonb,
  fil text,
  echeance date,
  statut text not null default 'attente' check (statut in ('attente','fait','plus_tard','non')),
  reponse text,
  transmis boolean not null default false,
  extra jsonb not null default '{}'::jsonb,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
alter table public.a_faire enable row level security;
drop policy if exists a_faire_coach on public.a_faire;
create policy a_faire_coach on public.a_faire for all to authenticated
  using (public.mon_role() = 'coach') with check (public.mon_role() = 'coach');
