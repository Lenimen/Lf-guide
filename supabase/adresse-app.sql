-- v551 (Leni 31/12/2026) : adresse demandée dans l'app (questionnaire d'entrée ou petite fenêtre).
-- La réponse va dans fiches_coach (coach seul) ; petites_reponses n'en garde que « ok ».
-- Elle ne remplace une adresse déjà notée que si le coach l'a demandée (eleves.reglages.demande_adresse).
alter table public.petites_reponses drop constraint petites_reponses_reponse_check;
alter table public.petites_reponses add constraint petites_reponses_reponse_check check (length(reponse) between 1 and 240);

create or replace function public.lf_reponse_adresse() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare demandee boolean;
begin
  if new.question <> 'adresse' or new.reponse = 'ok' then return new; end if;
  select coalesce(reglages, '{}'::jsonb) ? 'demande_adresse' into demandee from eleves where email = new.email;
  update fiches_coach set adresse = new.reponse
    where lower(email) = new.email and (demandee or coalesce(adresse, '') = '');
  if not exists (select 1 from fiches_coach where lower(email) = new.email) then
    insert into fiches_coach(email, prenom, adresse)
      select email, coalesce(nullif(prenom, ''), email), new.reponse from eleves where email = new.email;
  end if;
  update eleves set reglages = reglages - 'demande_adresse' where email = new.email and reglages ? 'demande_adresse';
  new.reponse := 'ok';
  return new;
end $$;
revoke all on function public.lf_reponse_adresse() from public, anon, authenticated;
create trigger petites_reponses_adresse before insert or update on public.petites_reponses for each row execute function lf_reponse_adresse();
