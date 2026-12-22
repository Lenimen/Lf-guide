-- Accompagnateur d'appel (22/12/2026) : script et notes, lisibles par la coach seule.
-- Le texte du script n'est JAMAIS dans ce dépôt (public) : il est déposé en base.
create table if not exists public.appel_script (
  cle     text primary key,                 -- 'actuel' (validé) ou 'propose' (à valider)
  titre   text not null,
  texte   text not null,
  valide  boolean not null default false,
  maj_le  timestamptz not null default now()
);
create table if not exists public.appel_notes (
  id          bigint generated always as identity primary key,
  demande_id  bigint,
  prospect    text not null default '',
  script      text not null default 'actuel',
  coches      int[] not null default '{}',
  fiche       jsonb not null default '{}',
  notes       text not null default '',
  cree_le     timestamptz not null default now(),
  maj_le      timestamptz not null default now(),
  fini_le     timestamptz
);
alter table public.appel_script enable row level security;
alter table public.appel_notes enable row level security;
drop policy if exists appel_script_coach on public.appel_script;
create policy appel_script_coach on public.appel_script for all to authenticated
  using (public.mon_role() = 'coach') with check (public.mon_role() = 'coach');
drop policy if exists appel_notes_coach on public.appel_notes;
create policy appel_notes_coach on public.appel_notes for all to authenticated
  using (public.mon_role() = 'coach') with check (public.mon_role() = 'coach');
revoke all on public.appel_script, public.appel_notes from anon;
