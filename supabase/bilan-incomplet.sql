-- Leni 31/12 (« Oui, avec ces textes ») : à 18 h (Bruxelles), une notification par bilan envoyé sans ses photos
-- et sans explication. Même définition que l'alerte dans l'app (photos : aucune, ou face, dos ou profil absent).
-- Texte sans donnée de santé : il s'affiche sur l'écran verrouillé.
create or replace function public.lf_bilan_incomplet(forcer boolean default false)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare j date := (now() at time zone 'Europe/Brussels')::date; n int;
begin
  if not forcer and extract(hour from now() at time zone 'Europe/Brussels') <> 18 then return 0; end if;
  insert into notifs(email,type,cle,titre,texte,lien)
    select e.email,'rappel','incomplet-'||b.id,'Ton bilan est incomplet. Ouvre l''app pour voir ce qui manque.','','#suivi-bilan'
      from bilans b join eleves e on e.email=b.email left join reglages r on r.email=e.email
     where b.cree_le > now() - interval '24 hours' and b.cree_le >= '2027-01-01' and b.traite_le is null
       and extract(isodow from b.semaine_du)=1
       and coalesce(b.ressenti,'') !~ '(^|\n)Pourquoi incomplet'
       and coalesce(e.actif,true) and coalesce(e.bascule,false) and not coalesce(e.test,false) and not lf_en_pause(e.reglages,j)
       and coalesce(e.reglages->>'rythme_bilan','') <> 'mois'
       and not coalesce(case when e.reglages->'avance'->>'photos2' ~ '^\d{4}-\d\d-\d\d$'
             then abs(round((b.semaine_du - (e.reglages->'avance'->>'photos2')::date) / 7.0))::int % 2 = 1 end, false)
       and coalesce(r.frequence,'jour') <> 'semaine' and coalesce((r.types->>'rappel')::boolean, true)
       and exists(select 1 from (values ('face|^fdb|^front'),('dos|^back|^bdb'),('profil|side')) v(m)
             where not exists(select 1 from photos_bilan p where p.email=b.email and p.semaine_du=b.semaine_du
                   and p.chemin is not null and p.pose ~ v.m))
    on conflict (email,cle) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.lf_bilan_incomplet(boolean) from public, anon, authenticated;

select cron.schedule('lf-bilan-incomplet', '0 16,17 * * *', 'select public.lf_bilan_incomplet()');
