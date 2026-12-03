-- Onglet Finances (coach seul). Rempli chaque nuit par la tâche du tableau de bord (6 h 07).
create table if not exists public.finances_mois (
  mois text primary key check (mois ~ '^[0-9]{4}-[0-9]{2}$'),
  contracte numeric not null default 0,   -- échéances signées qui tombent dans le mois (lecture à valider par Leni)
  collecte numeric not null default 0,    -- encaissé dans le mois
  fixes numeric not null default 0,
  abonnements numeric not null default 0,
  ponctuel numeric not null default 0,
  maj_le timestamptz not null default now()
);
create table if not exists public.finances_lignes (
  id text primary key,
  mois text not null references public.finances_mois(mois) on delete cascade,
  type text not null check (type in ('contracte','collecte','fixe','abonnement','ponctuel')),
  libelle text not null,
  montant numeric not null default 0,
  jour date,
  email text,                              -- élève concerné (contracte / collecte)
  classee boolean not null default true,   -- false = dépense à classer
  source text,
  maj_le timestamptz not null default now()
);
create index if not exists finances_lignes_mois on public.finances_lignes(mois);
alter table public.finances_mois enable row level security;
alter table public.finances_lignes enable row level security;
drop policy if exists finances_mois_coach on public.finances_mois;
create policy finances_mois_coach on public.finances_mois for all to authenticated
  using (public.mon_role() = 'coach') with check (public.mon_role() = 'coach');
drop policy if exists finances_lignes_coach on public.finances_lignes;
create policy finances_lignes_coach on public.finances_lignes for all to authenticated
  using (public.mon_role() = 'coach') with check (public.mon_role() = 'coach');
revoke all on public.finances_mois, public.finances_lignes from anon;
