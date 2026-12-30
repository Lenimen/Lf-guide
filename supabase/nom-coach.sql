create or replace function public.lf_nom_coach(p_email text) returns text
language sql stable security definer set search_path to 'public' as $f$
-- v545 (Leni 30/12) : nom d'un élève pour le coach ; mêmes prénoms = prénom et initiale. Mêmes règles que el11L dans l'app, à changer ensemble.
  with p as (
    select e.email, e.prenom, regexp_replace(translate(lower(coalesce(e.prenom,'')),'àâäáéèêëíîïìóôöòúùûüçñ','aaaaeeeeiiiioooouuuucn'),'[^a-z]','','g') pp,
           coalesce(e.test,false) test, f.nom_complet
    from eleves e left join fiches_coach f on f.email=e.email
    where e.email not in (select email from coachs)),
  q as (
    select p.*, replace(pp,'th','t') k, coalesce(
      (select w from unnest(regexp_split_to_array(trim(coalesce(nom_complet,'')),'\s+')) with ordinality u(w,o)
        where regexp_replace(translate(lower(w),'àâäáéèêëíîïìóôöòúùûüçñ','aaaaeeeeiiiioooouuuucn'),'[^a-z]','','g') not in ('',pp) order by o limit 1),
      (select z from (select regexp_replace(regexp_replace(lower(w),'[^a-z]','','g'),coalesce(nullif(pp,''),'~'),'') z, o
        from unnest(regexp_split_to_array(split_part(p.email,'@',1),'[._-]+')) with ordinality u(w,o)) t where z<>'' order by o limit 1),'') nf
    from p)
  select q.prenom || case
    when q.test then case when exists(select 1 from q a where a.k=q.k and not a.test) then ' test' else '' end
    when q.nf='' or not exists(select 1 from q a where a.k=q.k and not a.test and a.email<>q.email) then ''
    when exists(select 1 from q a where a.k=q.k and not a.test and a.email<>q.email and upper(left(a.nf,1))=upper(left(q.nf,1))) then ' '||upper(left(q.nf,1))||lower(substr(q.nf,2,2))||'.'
    else ' '||upper(left(q.nf,1))||'.' end
  from q where q.email=lower(p_email) limit 1
$f$;
revoke all on function public.lf_nom_coach(text) from public, anon, authenticated;
do $m$
declare r record; d text; n int := 0;
begin
  for r in select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname in
    ('lf_automatisations','lf_bilan_manquant','lf_bilan_push','lf_envoi_exercice','lf_envoi_formation','lf_etape_push','lf_message_push','lf_notifs_jour','lf_questionnaire_push','lf_rappel_messages','lf_rappels_coach','lf_seance_push','lf_supprime_compte')
  loop
    d := pg_get_functiondef(r.oid);
    d := replace(d,'coalesce(e.prenom,','coalesce(lf_nom_coach(e.email),');
    d := replace(d,'select prenom from eleves where','select lf_nom_coach(email) from eleves where');
    d := replace(d,'select prenom into','select lf_nom_coach(email) into');
    d := replace(d,'select e.prenom, min(m.cree_le) d0','select lf_nom_coach(e.email) prenom, min(m.cree_le) d0');
    if d = pg_get_functiondef(r.oid) then raise exception 'rien changé : %', r.proname; end if;
    execute d; n := n+1;
  end loop;
  if n<>13 then raise exception 'attendu 13, fait %', n; end if;
end $m$;
