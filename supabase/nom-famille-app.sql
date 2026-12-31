-- v566 (Leni 31/12/2026) : nom de famille manquant demandé dans l'app (petite fenêtre).
-- Demande : eleves.reglages.demande_nom. La réponse complète fiches_coach.nom_complet (coach seul) ;
-- petites_reponses n'en garde que « ok ».
create or replace function public.lf_reponse_nom() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare demandee boolean;
begin
  if new.question <> 'nom_famille' or new.reponse = 'ok' then return new; end if;
  select coalesce(reglages, '{}'::jsonb) ? 'demande_nom' into demandee from eleves where email = new.email;
  update fiches_coach set nom_complet = trim(coalesce(nullif(prenom, ''), '') || ' ' || trim(new.reponse)), maj_le = now()
    where lower(email) = new.email and (demandee or coalesce(nom_complet, '') = '');
  if not exists (select 1 from fiches_coach where lower(email) = new.email) then
    insert into fiches_coach(email, prenom, nom_complet)
      select email, coalesce(nullif(prenom, ''), email), trim(coalesce(prenom, '') || ' ' || trim(new.reponse)) from eleves where email = new.email;
  end if;
  update eleves set reglages = reglages - 'demande_nom' where email = new.email and reglages ? 'demande_nom';
  new.reponse := 'ok';
  return new;
end $$;
revoke all on function public.lf_reponse_nom() from public, anon, authenticated;
drop trigger if exists petites_reponses_nom on public.petites_reponses;
create trigger petites_reponses_nom before insert or update on public.petites_reponses for each row execute function lf_reponse_nom();
