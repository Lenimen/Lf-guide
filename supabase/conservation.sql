/* Conservation : 12 mois après la fin du suivi, puis effacement.
   PAS INSTALLÉ : ce fichier est un modèle prêt, essayé sur un faux élève puis annulé. Son installation et chaque effacement demandent l'accord du coach.
   lf_effacer_eleve(mail)        : liste ce qui serait effacé, sans rien toucher.
   lf_effacer_eleve(mail, true)  : efface. Refusé si l'élève est actif, si les 12 mois ne sont pas passés (sauf demande de l'élève), ou s'il reste des photos et vidéos
                                   (elles s'effacent d'abord par l'API de stockage, jamais en SQL).
   Gardés, avec leur propre durée : consentements (preuve d'accord), paiements et leurs factures PDF (espace « factures », 10 ans).
   Avant d'effacer : récupérer les factures depuis la fiche de l'élève, elle disparaît avec lui. */
create or replace function public.lf_effacer_eleve(p_email text, p_effacer boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_mail text := lower(trim(p_email)); v_fin date; v_actif boolean; v_table text; n bigint; v_res jsonb := '{}'; v_fichiers bigint;
begin
  if mon_role() is distinct from 'coach' then raise exception 'réservé au coach'; end if;
  if exists (select 1 from coachs where lower(email) = v_mail) then raise exception 'compte du coach'; end if;
  select e.actif, coalesce(f.fin, case when coalesce(e.reglages->>'sans_engagement','')<>'true' then e.date_debut + e.duree_sem * 7 end) into v_actif, v_fin
    from eleves e left join lateral (select max(x.fin) fin from fiches_coach x where lower(x.email) = v_mail) f on true
    where lower(e.email) = v_mail;
  /* compte gratuit d'un visiteur : pas de fiche élève, seulement sa demande */
  if not found and not exists (select 1 from demandes_suppression d where d.email = v_mail) then raise exception 'compte introuvable'; end if;
  select count(*) into v_fichiers from storage.objects where bucket_id = 'bilan-photos' and lower(split_part(name, '/', 1)) = v_mail;
  if p_effacer then
    if v_actif then raise exception 'élève encore actif'; end if;
    /* demande de l'élève (« Supprimer mon compte ») : pas d'attente de 12 mois */
    if not exists (select 1 from demandes_suppression d where d.email = v_mail)
       and (v_fin is null or v_fin + interval '12 months' > current_date) then raise exception 'les 12 mois ne sont pas passés'; end if;
    if v_fichiers > 0 then raise exception 'il reste % photos ou vidéos', v_fichiers; end if;
  end if;
  /* toutes les tables qui portent un e-mail, celles à venir comprises */
  for v_table in
    select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
    where c.table_schema = 'public' and c.column_name = 'email' and t.table_type = 'BASE TABLE'
      and c.table_name not in ('consentements', 'paiements', 'coachs', 'eleves')
    order by 1
  loop
    if p_effacer then execute format('delete from public.%I where lower(email) = $1', v_table) using v_mail; get diagnostics n = row_count;
    else execute format('select count(*) from public.%I where lower(email) = $1', v_table) into n using v_mail; end if;
    if n > 0 then v_res := v_res || jsonb_build_object(v_table, n); end if;
  end loop;
  /* alertes du coach qui citent cet élève */
  if p_effacer then
    delete from notifs where position(v_mail in lower(cle)) > 0;
    delete from eleves where lower(email) = v_mail;
    delete from auth.users where lower(email) = v_mail;
  end if;
  return jsonb_build_object('fin', v_fin, 'echeance', (v_fin + interval '12 months')::date, 'efface', p_effacer, 'fichiers', v_fichiers, 'lignes', v_res);
end $function$;
revoke all on function public.lf_effacer_eleve(text, boolean) from public, anon;
grant execute on function public.lf_effacer_eleve(text, boolean) to authenticated;
