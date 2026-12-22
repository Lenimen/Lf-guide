-- v444 (Leni 03/12 : « notification à +2 h en recharge ») : deux heures après le dernier repas coché, une question à l'élève.
-- Seulement pendant un mode recharge activé par Leni pour cet élève, une fois par repas au plus, entre 8 h et 22 h (Bruxelles),
-- et jamais si l'élève a déjà noté sa digestion depuis ce repas. Le texte ne cite aucune donnée de l'élève.
create or replace function public.lf_recharge_rappel() returns integer language sql security definer set search_path to 'public' as $function$
  with ici as (select (now() at time zone 'Europe/Brussels') as t),
  dernier as (
    select distinct on (j.email) j.email, j.id, j.cree_le
      from journal_alim j, ici
     where j.coche and j.jour >= ici.t::date - 1 and j.cree_le > now() - interval '1 day'
       and exists (select 1 from recharge_modes m where m.email = j.email and ici.t::date between m.debut and m.fin)
     order by j.email, j.cree_le desc),
  pose as (
    insert into notifs(email,type,cle,titre,texte,lien)
    select d.email, 'rappel', 'recharge-' || to_char(d.cree_le at time zone 'UTC','YYYYMMDDHH24MI'), 'Comment tu te sens depuis ton repas ?', 'Note-le en quelques secondes dans Mon suivi.', '#suivi'
      from dernier d join eleves e on e.email = d.email, ici
     where e.actif and not lf_en_pause(e.reglages, ici.t::date)
       and d.cree_le between now() - interval '3 hours' and now() - interval '2 hours'
       and extract(hour from ici.t) between 8 and 21
       and not exists (select 1 from recharge_reponses r where r.email = d.email and r.type = 'digestion' and r.cree_le > d.cree_le)
    on conflict (email,cle) do nothing
    returning 1)
  select count(*)::int from pose;
$function$;
revoke execute on function public.lf_recharge_rappel() from public, anon, authenticated;
select cron.schedule('lf-recharge-rappel', '*/15 * * * *', 'select public.lf_recharge_rappel()');
