-- v496 (Leni 25/12, « Go les 3 choses ») : une note de réglages machine par exercice, partagée entre l'élève et son coach.
create table if not exists public.reglages_exo(
  email text not null references public.eleves(email) on update cascade on delete cascade,
  exo text not null check (length(exo) between 1 and 160),
  texte text not null default '' check (length(texte) <= 500),
  par text not null check (par in ('eleve','coach')),
  maj_le timestamptz not null default now(),
  primary key (email, exo));
alter table public.reglages_exo enable row level security;
revoke all on public.reglages_exo from anon;
grant select, insert, update, delete on public.reglages_exo to authenticated;
create policy rx_coach on public.reglages_exo for all to authenticated
  using ((select mon_role()) = 'coach') with check ((select mon_role()) = 'coach');
create policy rx_eleve_lit on public.reglages_exo for select to authenticated
  using (email = lower((select auth.jwt()) ->> 'email') and (select mon_role()) = 'eleve');
create policy rx_eleve_ajoute on public.reglages_exo for insert to authenticated
  with check (email = lower((select auth.jwt()) ->> 'email') and (select est_faux_eleve()) and par = 'eleve');
create policy rx_eleve_change on public.reglages_exo for update to authenticated
  using (email = lower((select auth.jwt()) ->> 'email') and (select est_faux_eleve()))
  with check (email = lower((select auth.jwt()) ->> 'email') and (select est_faux_eleve()) and par = 'eleve');
