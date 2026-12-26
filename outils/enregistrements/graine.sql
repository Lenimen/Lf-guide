-- élève et coach fictifs
insert into coachs values('leni@thelfmethod.com');
insert into eleves(email,prenom,date_debut,duree_sem,actif,bascule,test,categories,formations) values
 ('eleve@exemple.test','Testeur',(current_date-60),26,true,true,false,'{mp}','{1}'),
 ('athlete@exemple.test','Athlete',(current_date-60),40,true,true,false,'{mp}','{1,2,3}'),
 ('neuf@exemple.test','Nouveau',current_date-1,26,true,true,false,'{}','{1}'),
 ('reserve@exemple.test','Reserve',(current_date+20),26,true,true,false,'{}','{1}'),
 ('leni@thelfmethod.com','Leni',(current_date-60),104,true,true,false,'{mp}','{1,2,3}'),
 ('femme@exemple.test','Testeuse',(current_date-60),26,true,true,false,'{bk}','{1}');
update eleves set reglages='{"statut":"prepa","prepa":{"date":"2027-05-15"}}' where email='athlete@exemple.test';
insert into consentements(email,objet,version,accepte) select e,'sante',v,true from unnest(array['eleve@exemple.test','athlete@exemple.test','femme@exemple.test','reserve@exemple.test','leni@thelfmethod.com']) e, generate_series(5,12) v;
insert into questionnaires(email,reponses,etape,fini_le) select e,'{"_v":99}',20,now() from unnest(array['eleve@exemple.test','athlete@exemple.test','femme@exemple.test','reserve@exemple.test']) e;
insert into profil_nutri(email,sexe,naissance,taille_cm) values('eleve@exemple.test','h','1998-01-01',180),('femme@exemple.test','f','1998-01-01',165),('athlete@exemple.test','h','1998-01-01',180);
insert into auth.users(email) select email from eleves union select 'leni@thelfmethod.com' union select 'visiteur@exemple.test';
insert into programmes(email,type,nom,version,debut,actif,contenu)
 select e,'entrainement','Programme test',1,current_date-30,true,'{"jours":[{"nom":"Push","exos":[{"n":"Développé couché - Barre","m":"Pectoraux","s":"3","r":"6-8","rp":"3 min"},{"n":"Pec fly - Machine","m":"Pectoraux","s":"2","r":"8-12","rp":"2 min"}]},{"nom":"Pull","exos":[{"n":"Tirage vertical - Poulie","m":"Dos","s":"3","r":"6-10","rp":"3 min"}]}],"cycle":null}'::jsonb from unnest(array['eleve@exemple.test','athlete@exemple.test','femme@exemple.test','leni@thelfmethod.com']) e;
insert into programmes(email,type,nom,version,debut,actif,contenu)
 select e,'nutrition','Semaine type',1,current_date-30,true,'{"on":{"p":180,"g":350,"l":70},"off":{"p":180,"g":250,"l":80},"jours":["on","on","off","on","on","off","off"]}'::jsonb from unnest(array['eleve@exemple.test','athlete@exemple.test','femme@exemple.test','leni@thelfmethod.com']) e;
insert into programmes(email,type,nom,version,debut,actif,contenu)
 select e,'plan','Plan alimentaire',1,current_date-30,true,'{"titre":"Plan alimentaire","repas":[{"titre":"Repas 1","nom":"Repas 1","items":[{"alt":"Glucides","choix":[{"id":"a1","nom":"Riz basmati","qte":100,"k":350,"p":7,"g":78,"l":1}]},{"alt":"Protéines","choix":[{"id":"a2","nom":"Poulet","qte":150,"k":165,"p":35,"g":0,"l":2}]}]},{"titre":"Repas 2","nom":"Repas 2","items":[{"alt":"Glucides","choix":[{"id":"a3","nom":"Pâtes","qte":100,"k":350,"p":12,"g":70,"l":2}]}]}],"off":[]}'::jsonb from unnest(array['eleve@exemple.test','athlete@exemple.test','femme@exemple.test','leni@thelfmethod.com']) e;
insert into programmes(email,type,nom,version,debut,actif,contenu)
 select e,'complements','Compléments',1,current_date-30,true,'{"liste":[{"nom":"Créatine","dose":"5 g","moment":"Matin"},{"nom":"Oméga 3","dose":"2 gélules","moment":"Midi"}]}'::jsonb from unnest(array['eleve@exemple.test','athlete@exemple.test','femme@exemple.test','leni@thelfmethod.com']) e;
insert into mesures(email,jour,poids,heure) select e,current_date-i,80+i*0.1,'07:30' from unnest(array['eleve@exemple.test','athlete@exemple.test','femme@exemple.test']) e, generate_series(1,20) i;
insert into executions(email,exercice,video_url,note,cree_le) values('eleve@exemple.test','Développé couché - Barre','eleve@exemple.test/exec/a.mp4','note élève',now()-interval '1 day'),('eleve@exemple.test','Pec fly - Machine','eleve@exemple.test/exec/b.mp4',null,now()-interval '2 day'),('eleve@exemple.test','Tirage vertical - Poulie','eleve@exemple.test/exec/c.mp4',null,now()-interval '3 day');
insert into bilans(email,semaine_du,poids,seances,seances_obj,sommeil,energie,faim,ressenti,cree_le) values('eleve@exemple.test',date_trunc('week',current_date)::date-7,80,3,4,4,4,3,'Bonne semaine',now()-interval '2 day'),('athlete@exemple.test',date_trunc('week',current_date)::date-7,80,3,4,4,4,3,'RAS',now()-interval '2 day');
insert into paiements(email,echeance,montant,moyen) values('eleve@exemple.test',current_date+10,400,'virement');
insert into messages(email,de,texte) values('eleve@exemple.test','coach','Coucou'),('eleve@exemple.test','eleve','Salut');
insert into missions(email,semaine_du,texte) select 'eleve@exemple.test',date_trunc('week',current_date)::date,'Mission test';
insert into notifs(email,type,titre,cle) values('eleve@exemple.test','leni','Notif test','t1');
insert into formation_envois(email,lecon,texte) values('eleve@exemple.test','C01.1','Mon exercice');
insert into demandes_appel(email,motif,reponses) values('eleve@exemple.test','question','{"prenom":"Testeur"}');
insert into a_faire(id,titre,onglet,statut) values('t-1','Carte test 1','aujourdhui','attente'),('t-2','Carte test 2','aujourdhui','attente');
insert into automatisations(semaine,titre,texte,actif) values(4,'Règle test','x',false);
insert into photos_bilan(email,semaine_du,pose,chemin) values('eleve@exemple.test',date_trunc('week',current_date)::date-7,'mp-face','eleve@exemple.test/p1.jpg'),('eleve@exemple.test',date_trunc('week',current_date)::date-7,'mp-dos','eleve@exemple.test/p2.jpg');
insert into aliments(email,nom,kcal,p,g,l,portion,source) values('leni@thelfmethod.com','Riz basmati',350,7,78,1,100,'coach'),('eleve@exemple.test','Mon yaourt',60,10,4,0,100,'perso');
