-- v596 (01/01/2027) : « préfère sans » noté par Leni depuis la fiche. Le coach ne peut écrire QUE ce non, jamais un oui à la place de l'élève.
create or replace function public.lf_prefere_sans(p_email text) returns void language plpgsql security definer set search_path to 'public' as $$
declare v_mail text := lower(trim(p_email));
begin
  if mon_role() is distinct from 'coach' then raise exception 'réservé au coach'; end if;
  if not exists (select 1 from eleves where email = v_mail) then raise exception 'élève introuvable'; end if;
  insert into consentements(email, objet, version, accepte, agent) values (v_mail, 'assistant_mac', 1, false, 'noté par Leni depuis la fiche');
end $$;
revoke all on function public.lf_prefere_sans(text) from public, anon;
grant execute on function public.lf_prefere_sans(text) to authenticated;
-- Ouvrir un élève (après le oui écrit de Leni pour cette personne) : update eleves set reglages = coalesce(reglages, '{}') || '{"essai_ia": true}' where email = '…';
-- Le fermer : même ligne avec false. Le Mac efface alors ses lectures au passage suivant (action « effacer » de ia-mac).
