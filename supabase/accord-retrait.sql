
-- v546 (30/12) accord_mac_retrait_carte, INSTALLÉ (nom par lf_nom_coach)
create or replace function public.lf_accord_mac_retire() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_nom text; v_avant boolean;
begin
  if new.accepte then return new; end if;
  select accepte into v_avant from consentements where email = new.email and objet = new.objet and id <> new.id order by cree_le desc limit 1;
  if not coalesce(v_avant, false) then return new; end if;
  v_nom := lf_nom_coach(new.email);
  insert into a_faire(id, onglet, titre, contexte, reco, options, fil, echeance, extra)
    values ('retrait-' || new.objet || '-' || new.id, 'eleves', 'Effacer le dossier de ' || coalesce(v_nom, 'un élève') || ' sur le Mac',
      case new.objet when 'execution_mac' then 'Accord retiré pour la mesure de ses vidéos d''exécution.' else 'Accord retiré pour le rangement de ses photos de posing.' end || ' Le programme ne doit plus les utiliser.',
      'Voir la liste, puis l''effacer.', '["Montre-moi la liste"]', 'Vérifier notre conformité au RGPD', (now() at time zone 'Europe/Brussels')::date + 7,
      jsonb_build_object('temps', '1 min', 'priorite', 6))
    on conflict (id) do nothing;
  return new;
end $$;
revoke all on function public.lf_accord_mac_retire() from public, anon, authenticated;
create trigger consentements_accord_mac_retire after insert on public.consentements for each row when (new.objet in ('execution_mac', 'poses_mac')) execute function public.lf_accord_mac_retire();

