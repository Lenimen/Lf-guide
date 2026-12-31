-- Leni 31/12 : notification à l'élève le matin (8 h, Bruxelles) de son jour de bilan, s'il ne l'a pas déjà envoyé.
-- Texte validé par Leni le 31/12 : « C'est le jour de ton bilan. Remplis-le dans l'app aujourd'hui, avec tes photos. »
-- Le téléphone n'affiche que le titre de la notification : les deux phrases sont donc dans le titre.
-- « Jour réel » = celui que l'app montre à l'élève (dimanche quand rien n'est réglé ; mercredi et dimanche en prépa serrée).
create or replace function public.lf_bilan_jour_liste(j date)
returns table(email text, photos boolean)
language sql stable security definer set search_path to 'public' as $$
  select e.email,
         coalesce(e.reglages->>'rythme_bilan','') <> 'mois'
         and not coalesce(case when e.reglages->'avance'->>'photos2' ~ '^\d{4}-\d\d-\d\d$'
               then abs(round((date_trunc('week', j)::date - (e.reglages->'avance'->>'photos2')::date) / 7.0))::int % 2 = 1 end, false)
    from eleves e left join reglages r on r.email = e.email
   where coalesce(e.actif,true) and coalesce(e.bascule,false) and not coalesce(e.test,false) and not lf_en_pause(e.reglages,j)
     and (e.date_debut is null or e.date_debut <= j)
     and coalesce(r.frequence,'jour') <> 'semaine' and coalesce((r.types->>'rappel')::boolean, true)
     and case when lf_prepa_serree(e.reglages, j) then extract(dow from j)::int in (0,3)
         else extract(dow from j)::int = case when coalesce(case when e.reglages->>'jour_bilan' ~ '^[0-6]$' then (e.reglages->>'jour_bilan')::int end, r.jour_bilan::int) = 3 then 3 else 0 end end
     -- bilan hebdo déjà envoyé (semaine_du un lundi ; les autres sont des bilans demandés en plus)
     and not exists(select 1 from bilans b where b.email=e.email and extract(isodow from b.semaine_du)=1
           and b.cree_le >= (j - case when lf_prepa_serree(e.reglages, j) then 1 else 2 end)::timestamp at time zone 'Europe/Brussels')
     -- rythme mensuel : rien pendant les 4 semaines après le dernier
     and not (coalesce(e.reglages->>'rythme_bilan','') = 'mois'
           and exists(select 1 from bilans b where b.email=e.email and extract(isodow from b.semaine_du)=1 and b.semaine_du > date_trunc('week', j)::date - 28))
$$;

create or replace function public.lf_bilan_jour(forcer boolean default false)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare j date := (now() at time zone 'Europe/Brussels')::date; n int;
begin
  if not forcer and extract(hour from now() at time zone 'Europe/Brussels') <> 8 then return 0; end if;
  insert into notifs(email,type,cle,titre,texte,lien)
    select l.email,'rappel','jour-bilan-'||j,
           lf_texte('rappel.bilan.titre','C''est le jour de ton bilan. Remplis-le dans l''app aujourd''hui')||case when l.photos then ', avec tes photos.' else '.' end,
           '','#suivi-bilan'
      from lf_bilan_jour_liste(j) l
    on conflict (email,cle) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.lf_bilan_jour_liste(date) from public, anon, authenticated;
revoke all on function public.lf_bilan_jour(boolean) from public, anon, authenticated;

select cron.schedule('lf-bilan-jour', '0 6,7 * * *', 'select public.lf_bilan_jour()');
