-- v523 (Leni 27/12/2026, « Oui, valide les textes ») : « Supprimer mon compte » dans Paramètres.
-- v524 : aussi pour un compte gratuit ; son accord pour recevoir des messages passe à non. Le texte de la carte est abrégé ici.
-- La personne connectée demande la suppression : son accès se ferme tout de suite, le coach reçoit la demande. Rien n'est effacé ici.
create table if not exists public.demandes_suppression(
  email text primary key,
  quand timestamptz not null default now());
alter table public.demandes_suppression enable row level security;
revoke all on public.demandes_suppression from anon, authenticated;
grant select, delete on public.demandes_suppression to authenticated;
create policy ds_coach on public.demandes_suppression for all to authenticated
  using ((select mon_role()) = 'coach') with check ((select mon_role()) = 'coach');

create or replace function public.lf_supprime_compte() returns date
language plpgsql security definer set search_path to 'public' as $$
declare v_mail text := lower(auth.jwt() ->> 'email'); v_nom text; v_limite date := (now() at time zone 'Europe/Brussels')::date + 30; v_cle text; v_txt text; c record;
begin
  if auth.uid() is null or coalesce(v_mail, '') = '' then raise exception 'non connecté'; end if;
  if exists (select 1 from coachs where lower(email) = v_mail) then raise exception 'compte du coach'; end if;
  insert into demandes_suppression(email) values (v_mail) on conflict (email) do update set quand = now();
  select prenom into v_nom from eleves where email = v_mail;
  update eleves set actif = false where email = v_mail;
  update reglages set push = null, push_ios = null where email = v_mail;
  delete from sante_jetons where email = v_mail;
  update prospects set consentement = false, consent_texte = left('Retiré le ' || to_char(now() at time zone 'Europe/Brussels', 'DD/MM/YYYY') || ' : ' || consent_texte, 400) where lower(email) = v_mail and consentement;
  v_cle := 'suppr-' || md5(v_mail || now()::text);
  v_txt := 'Son accès est fermé. À effacer avant le ' || to_char(v_limite, 'DD/MM/YYYY') || ', après avoir vu la liste.';
  for c in select email from coachs loop
    insert into notifs(email, type, cle, titre, texte, lien)
      values (c.email, 'eleve', v_cle, left(coalesce(v_nom, 'Un compte'), 40) || ' demande la suppression de son compte', v_txt, '#coach');
  end loop;
  insert into a_faire(id, onglet, titre, contexte, reco, options, fil, echeance, extra)
    values (v_cle, 'eleves', 'Effacer le compte de ' || coalesce(v_nom, v_mail), v_txt, 'Voir la liste, l''effacer, puis lui écrire que c''est fait.',
      '["Montre-moi la liste"]', 'Vérifier notre conformité au RGPD', v_limite - 23, jsonb_build_object('temps', '1 min', 'priorite', 6, 'premiere', to_char(v_limite - 23, 'YYYY-MM-DD')));
  delete from auth.sessions where user_id = auth.uid();
  return v_limite;
end $$;
revoke all on function public.lf_supprime_compte() from public, anon;
grant execute on function public.lf_supprime_compte() to authenticated;

-- Un accord retiré se garde avec sa date
alter table public.prospects drop constraint if exists prospects_consentement_check;
alter table public.prospects add constraint prospects_consentement_check check (consentement or consent_texte like 'Retiré le %');
