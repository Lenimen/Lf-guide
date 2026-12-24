-- v483 (Leni 24/12, 0 h 03) : un seul rappel groupé par jour, pour Leni, quand un message d'élève attend une réponse depuis 12 h.
-- Jamais la nuit (9 h à 21 h, Bruxelles). Rien n'est envoyé aux élèves. « Pas besoin de réponse » = alertes_vues, clé sansrep-<id du dernier message>.
create or replace function public.lf_rappel_messages() returns integer language plpgsql security definer set search_path to 'public' as $f$
declare h integer := extract(hour from now() at time zone 'Europe/Brussels'); j text := to_char(now() at time zone 'Europe/Brussels','YYYY-MM-DD'); qui text; nb integer; n integer; delai integer;
begin
  -- réglage de Leni dans l'app (Réglages) : heures d'attente, 0 = coupé
  delai := coalesce((select nullif(regexp_replace(donnees,'\D','','g'),'')::integer from contenus where cle='coach-rappel-messages'),0);
  if delai <= 0 then return 0; end if;
  if h < 9 or h >= 21 then return 0; end if;
  select string_agg(prenom, ', ' order by d0), count(*) into qui, nb from (
    select e.prenom, min(m.cree_le) d0
    from messages m join eleves e on e.email=m.email
    where m.de='eleve' and m.retire_le is null and e.bascule and not coalesce(e.test,false) and coalesce(e.actif,true)
      and not exists (select 1 from coachs c where c.email=m.email)
      and m.cree_le > now() - interval '14 days'
      and coalesce(m.texte,'') not like 'Demande de séance en présentiel : %' and coalesce(m.texte,'') not like 'J''accepte la séance en présentiel %'
      and not exists (select 1 from messages r where r.email=m.email and r.de='coach' and r.retire_le is null and r.cree_le > m.cree_le)
      and not exists (select 1 from alertes_vues a where a.email=m.email and a.cle ~ '^sansrep-[0-9]+$' and substring(a.cle from 9)::bigint >= m.id)
    group by e.email, e.prenom having min(m.cree_le) < now() - make_interval(hours => delai)) z;
  if coalesce(nb,0)=0 then return 0; end if;
  insert into notifs(email,type,cle,titre,texte,lien)
  select c.email,'auto','attente-'||j, case when nb=1 then '1 élève attend ta réponse' else nb||' élèves attendent ta réponse' end, qui, '#coach-discussion' from coachs c
  on conflict (email,cle) do nothing;
  get diagnostics n = row_count; return n;
end $f$;
insert into public.contenus(cle,mime,donnees,base64) values('coach-rappel-messages','text/plain','12',false) on conflict (cle) do nothing;
revoke all on function public.lf_rappel_messages() from public, anon, authenticated;
select cron.schedule('lf-rappel-messages','5 * * * *','select public.lf_rappel_messages()');
