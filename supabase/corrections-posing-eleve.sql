-- v470 : l'élève lit ses propres corrections de posing (jamais les autres repères du coach, jamais celles d'un autre).
drop policy if exists reperes_posing_com_eleve on public.reperes;
create policy reperes_posing_com_eleve on public.reperes for select to authenticated
  using (type = 'posing_com' and email = lower((select auth.jwt()) ->> 'email'));
