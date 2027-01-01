-- v567 (Leni, 31/12 : « est-ce que l'assistant IA il peut être proactif et m'envoyer des notifications ? ») : « Ta lecture de bilan est prête »,
-- une par jour au plus, de 9 h à 22 h (Bruxelles). Déposée la nuit : elle part à 9 h, sauf si l'analyse a déjà été vue. Aucun détail sur l'écran verrouillé.
-- Retour arrière : drop trigger ia_mac_notif on public.ia_mac; select cron.unschedule('lf-analyse-prete'); drop function public.lf_analyse_prete_trg(), public.lf_analyse_prete();
create or replace function public.lf_analyse_prete() returns integer language plpgsql security definer set search_path to 'public' as $f$
declare t timestamp := now() at time zone 'Europe/Brussels'; n integer;
begin
  if extract(hour from t) not between 9 and 21 then return 0; end if;
  if not exists (select 1 from ia_mac where genre='analyse' and de='mac' and lu_le is null and cree_le > greatest(now() - interval '24 hours', (select max(lu_le) from ia_mac where genre='analyse'))) -- pas pour une version remplacée, restée non lue
  then return 0; end if;
  insert into notifs(email,type,cle,titre,texte,lien)
    select c.email,'auto','analyse-'||to_char(t,'YYYY-MM-DD'),'Ta lecture de bilan est prête','C''est ton bilan à toi, pas celui d''un élève. Toi seul la vois.','#eleve-'||c.email||':analyse' from coachs c
    on conflict (email,cle) do nothing;
  get diagnostics n = row_count; return n;
end $f$;
create or replace function public.lf_analyse_prete_trg() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  begin perform lf_analyse_prete(); exception when others then raise warning 'lf_analyse_prete : %', sqlerrm; end; -- une notification ratée ne perd jamais l'analyse
  return new;
end $f$;
revoke all on function public.lf_analyse_prete(), public.lf_analyse_prete_trg() from public, anon, authenticated;
drop trigger if exists ia_mac_notif on public.ia_mac;
create trigger ia_mac_notif after insert on public.ia_mac for each row when (new.genre = 'analyse' and new.de = 'mac') execute function public.lf_analyse_prete_trg();
select cron.schedule('lf-analyse-prete','2 * * * *','select public.lf_analyse_prete()');
