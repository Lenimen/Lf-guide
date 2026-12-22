-- v423 (22/12/2026) : relances et annonces de modules. Remplace lf_relances() (appelée chaque jour à 16 h 40 UTC par lf-relances).
-- 1. Rien pour un élève qui ne s'est jamais connecté lui-même (auth.users.last_sign_in_at) : une coche ou un réglage posé par Leni ne compte plus.
-- 3. (v424) Sans engagement (eleves.reglages.sans_engagement) : pas d'avis « Avant la fin ».
-- 2. Une seule annonce par semaine, le jour où sort le dernier module de la semaine ; elle cite tous les modules sortis.
create or replace function public.lf_relances() returns integer language plpgsql security definer set search_path to 'public' as $function$
declare
  ordre text[] := array['contrat','start','bienvenue','academy','appli','depart','mesures','video','go'];
  titres jsonb := '{"contrat":"Signer ton contrat","bienvenue":"Regarder la vidéo de bienvenue","academy":"Commencer la Formation : C01 à C03","appli":"Installer l''app de suivi","depart":"Remplir le questionnaire de départ","mesures":"Prendre tes mensurations","go":"Jour 1 : photos de départ et première séance"}';
  mods jsonb := '{"a03":["2026-11-30","Analyser un exercice (biomécanique)"],"a04":["2026-12-07","Comprendre ta programmation"],"e01":["2026-12-14","Le cas Gaëtan, 65 semaines de suivi"],"a05":["2026-12-21","Nutrition d''athlète et suppléments"],"a06":["2026-12-28","Ton rôle d''athlète : communication et esprit critique"]}';
  sem date := date_trunc('week',current_date)::date;
  nb int; dernier date; noms text;
  e record; faits text[]; prochaine text; derniere timestamptz; n int := 0; j int; fen record;
begin
  select count(*), max((value->>0)::date), string_agg(value->>1,' · ' order by (value->>0)::date, key) into nb, dernier, noms
    from jsonb_each(mods) where (value->>0)::date between sem and sem+6;
  for e in select el.email, el.etapes_faites, el.date_debut, el.duree_sem, coalesce(el.reglages->>'sans_engagement','')='true' as sans_eng from eleves el
      where el.actif and not lf_en_pause(el.reglages,current_date)
        and exists (select 1 from auth.users u where lower(u.email)=lower(el.email) and u.last_sign_in_at is not null) loop
    select max(q) into derniere from (select quand q from etapes_eleve where email=e.email union all select maj_le from reglages where email=e.email
      union all select u.last_sign_in_at from auth.users u where lower(u.email)=lower(e.email)) t;
    faits := coalesce(e.etapes_faites,'{}');
    faits := array(select x from unnest(faits || array(select etape from etapes_eleve where email=e.email and coche)) x
                   except select etape from etapes_eleve where email=e.email and not coche);
    -- « start » (LF START) et « video » (Leni) ne sont jamais relancées
    prochaine := (select o from unnest(ordre) with ordinality u(o,i) where o not in ('video','start') and not (o = any(faits)) order by i limit 1);
    if prochaine is not null and derniere < now() - interval '3 days' then
      insert into notifs(email,type,cle,titre,texte,lien) values (e.email,'etape','relance-'||prochaine,
        lf_texte('rappel.etape.titre','Prochaine étape :')||' '||lf_texte('etape.'||prochaine||'.t',titres->>prochaine),lf_texte('rappel.etape.texte','Tu en es là dans « Démarrer ». Une fois faite, coche-la.'),'#demarrer')
      on conflict (email,cle) do nothing;
      if found then n := n+1; end if;
    end if;
    if nb > 0 and dernier = current_date then
      insert into notifs(email,type,cle,titre,texte,lien) values (e.email,'formation','modules-'||sem,
        case when nb=1 then 'Nouveau module : '||noms else nb||' nouveaux modules cette semaine' end,
        case when nb=1 then 'Il est disponible dans l''onglet Formation.' else noms end,'#formation')
      on conflict (email,cle) do nothing;
    end if;
    -- avis sur le coaching : 3e semaine, mi-parcours, 3 semaines avant la fin (dates de l'espace coach)
    if e.date_debut is not null then
      j := current_date - e.date_debut;
      for fen in select * from (values ('s3',21,34,'Semaine 3'),('mid',84,104,'Mi-parcours'),('fin',coalesce(e.duree_sem,26)*7-21,coalesce(e.duree_sem,26)*7+7,'Avant la fin')) v(c,a,b,t) loop
        if j between fen.a and fen.b and not (fen.c='fin' and e.sans_eng) then
          insert into notifs(email,type,cle,titre,texte,lien) values (e.email,'etape','avis-'||fen.c,
            lf_texte('rappel.avis.titre','Ton avis sur le coaching')||' ('||fen.t||')',lf_texte('rappel.avis.texte','Deux minutes, une question par écran. Ça m''aide à ajuster ton suivi.'),'#accueil')
          on conflict (email,cle) do nothing;
        end if;
      end loop;
    end if;
  end loop;
  return n;
end $function$;
