/* Contrôle de l'accord entre l'app et la base (sans navigateur, une seconde) :
   - chaque colonne lue par sb.from('table').select('...') existe dans la base ;
   - aucun .limit() au-dessus de 1 000 : le serveur coupe à 1 000 lignes sans erreur, il faut passer par lfTout() ;
   - le code de la page se lit sans erreur de syntaxe (une seule erreur = écran bloqué sur le logo pour tout le monde) ;
   - chaque mission prépa tient en 120 caractères, limite de la base (un titre trop long fait refuser tout l'envoi).
   Usage : node outils/verif-base.js. Sortie non nulle s'il y a un problème.
   COLONNES est la copie du schéma de la base : à compléter quand une colonne est ajoutée
   (select table_name, string_agg(column_name,',') from information_schema.columns where table_schema='public' group by 1). */
const fs=require('fs'),path=require('path'),vm=require('vm');
const h=fs.readFileSync(process.argv[2]||path.join(__dirname,'..','app','index.html'),'utf8');
const COLONNES={
  a_faire:'id,onglet,titre,contexte,reco,options,fil,echeance,statut,reponse,transmis,extra,cree_le,maj_le',
  alertes_vues:'email,cle,vu_le',
  aliments:'id,email,nom,marque,code,kcal,p,g,l,portion,source,cree_le,nut',
  appel_notes:'id,demande_id,prospect,script,coches,fiche,notes,cree_le,maj_le,fini_le',
  appel_script:'cle,titre,texte,valide,maj_le',
  automatisations:'id,semaine,titre,texte,lien,actif,cree_le,cible,relance_jours',
  banque_connexion:'id,session_id,comptes,valide_jusqu,etat,derniere_synchro,erreur,maj_le',
  banque_operations:'id,compte,jour,montant,devise,libelle,contrepartie,categorie_proposee,statut,brut,cree_le',
  bilan_temps:'email,jour,secondes,maj_le',
  bilans:'id,email,semaine_du,poids,seances,seances_obj,sommeil,energie,faim,diete,ressenti,video_url,synthese,traite_le,cree_le,reponse,digestion,appreciation,contexte_wa,pense_bete,douleurs,retour_url,retour_vu_le,malade',
  bilans_coach:'bilan_id,pense_bete,contexte_wa,maj_le,analyse_claude,analyse_claude_etat,analyse_claude_le',
  coachs:'email',
  consentements:'id,email,objet,version,accepte,cree_le,agent',
  mesures_video:'execution_id,email,boite,cree_le',
  contenus:'cle,mime,donnees,base64,maj_le',
  demandes_suppression:'email,quand',
  petites_reponses:'email,question,reponse,quand',
  demandes_appel:'id,email,motif,reponses,cree_le,traite_le',
  eleves:'email,prenom,date_debut,duree_sem,actif,cree_le,lien_suivi,etapes_faites,lien_contrat,test,bascule,revision_sem,qe_ancien,categories,formations,reglages',
  ia_mac:'id,de,genre,boite,repond,cree_le,traite_le,lu_le',
  ia_mac_etat:'id,acces_empreinte,etat,vu_le,bilans_vu_le',
  erreurs_app:'id,cree_le,version,ecran,message,source,appareil,role',
  etapes_eleve:'email,etape,coche,par,quand,message,lien',
  executions:'id,email,exercice,video_url,note,correction,synthese,corrige_le,cree_le,annotations,vu_coach_le,correction_vu_le',
  fiches_coach:'id,email,prenom,nom_complet,telephone,adresse,num_entreprise,etape,cohorte,objectif,source,debut,fin,fin_engagement,renouvellement,tarif,total,moyen,rappels_auto,temoignage,prochaine_action,prochaine_action_le,notes,notion_id,cree_le,maj_le',
  finances_historique:'mois,ca,dep_pro,dep_a_verifier,dep_perso,note,source,maj_le',
  formation_eleve:'email,module,fait_le,envoye_le,vu_le',
  formation_envois:'id,email,lecon,texte,envoye_le,vu_le',
  ia_log:'id,email,quoi,cree_le',
  journal_alim:'id,email,jour,repas,nom,code,qte,kcal,p,g,l,cree_le,coche,nut,grp,photo,raison',
  ma_prepa:'email,competitions,phases,maj_le',
  messages:'id,email,de,texte,photo,cree_le,lu_le,audio,audio_s,retire_le',
  mesures:'id,email,jour,poids,taille,hanches,bras,cuisse,cree_le,heure,selles,poitrine,epaules',
  missions:'id,email,semaine_du,texte,fait_le,cree_le',
  modeles_bilan:'id,nom,frequence,questions,cree_le',
  notifs:'id,email,type,cle,titre,texte,lien,cree_le,lue_le,push_le',
  paiements:'id,email,echeance,montant,moyen,paye_le,lien,ref_stripe,cree_le,facture',
  photos_bilan:'id,email,semaine_du,pose,chemin,flou,cree_le,pump',
  plats:'id,email,nom,items,cree_le',
  prepa_etapes:'id,email,jour,titre,detail,scene,fait,cree_le',
  profil_nutri:'email,sexe,naissance,taille_cm,etat,regime,regles_abondantes,maj',
  programmes:'id,email,type,nom,version,debut,contenu,cree_le,actif',
  prospects:'email,prenom,instagram,origine,consentement,consent_texte,cree_le',
  questionnaires:'email,reponses,etape,fini_le,maj',
  recharge_modes:'id,email,debut,fin,repas,glucides,activite,poids_avant,poids_apres,look_note,look_texte,verdict,cree_le',
  recharge_reponses:'id,email,jour,type,heure,donnees,photo,cree_le',
  reglages:'email,types,frequence,push,maj_le,jour_bilan,push_ios',
  reglages_exo:'email,exo,texte,par,maj_le',
  remarques:'id,email,source,type,texte,jour,vu_le,cree_le',
  reperes:'id,email,type,texte,jour,actif,cree_le,mesure,avant,categorie',
  sante_jetons:'email,jeton_hash,cree_le,dernier_envoi',
  seance_cours:'email,data,maj_le',
  seances:'id,email,jour,seance,programme_id,ressenti,commentaire,duree_min,cree_le,lieu',
  seances_log:'id,email,jour,seance,exercice,groupe,series,cree_le,programme_id,note,reglage,lieu',
  stats:'id,quand,type,cible,source,role',
  suivi_jour:'email,jour,eau_l,pas,sommeil_h,kcal,complements,cree_le,adherence,prot,gluc,lip,cardio_min,cardio_type,sel_g,satiete,stress,note,type_jour,energie,fc_repos,vfc_ms,kcal_actives,digestion,plan_resp,cafeine'
};
/* Prévues mais pas encore créées : lues à travers schPrudent, l'app s'en passe tant qu'elles manquent. */
const EN_ATTENTE={suivi_jour:['moral'],cycle_regles:null};
const pb=[];const ligne=i=>h.slice(0,i).split('\n').length;let n=0;
for(const m of h.matchAll(/\.from\('([a-z_]+)'\)\.(?:select\('([^']*)'|(?:insert|upsert|update|delete)\()/g)){
  const t=m[1];n++;if(EN_ATTENTE[t]===null)continue;
  if(!COLONNES[t]){pb.push('ligne '+ligne(m.index)+' : la table '+t+' n\'existe pas dans la base');continue}
  const C=COLONNES[t].split(',').concat(EN_ATTENTE[t]||[]);
  /* « table_liee(*) » : lecture d'une table reliée, pas une colonne */
  if(m[2]&&m[2]!=='*')m[2].replace(/,?\w+\([^)]*\)/g,'').split(',').filter(c=>c.trim()!=='*').map(c=>c.trim()).filter(c=>c&&C.indexOf(c)<0).forEach(c=>pb.push('ligne '+ligne(m.index)+' : la colonne '+t+'.'+c+' n\'existe pas dans la base'))}
if(n<100)pb.push('seulement '+n+' accès à la base trouvés : le contrôle ne lit plus le code correctement');
let scripts=0;for(const m of h.matchAll(/<script>([\s\S]*?)<\/script>/g)){scripts++;try{new vm.Script(m[1],{filename:'index.html',lineOffset:ligne(m.index)-1})}catch(e){pb.push('erreur de syntaxe : '+String(e.stack).split('\n')[0]+' '+e.message)}}
if(!scripts)pb.push('aucun script trouvé dans la page');
for(const m of h.matchAll(/\.limit\((\d+)\)/g))if(+m[1]>1000)pb.push('ligne '+ligne(m.index)+' : .limit('+m[1]+') est coupé à 1 000 par le serveur, passer par lfTout()');
const i=h.indexOf('var ATH_MP=['),bloc=i<0?'':h.slice(i,h.indexOf('];',i)),T=[...bloc.matchAll(/\{t:'((?:\\'|[^'])*)'/g)].map(m=>m[1].replace(/\\'/g,"'"));
if(!T.length)pb.push('missions prépa (ATH_MP) introuvables');
T.filter(t=>t.length>120).forEach(t=>pb.push('mission prépa trop longue ('+t.length+' caractères, 120 au plus) : « '+t.slice(0,60)+'… »'));
pb.forEach(x=>console.log('✗ '+x));
console.log(pb.length?pb.length+' problème(s)':'✓ '+n+' accès à la base, '+T.length+' missions prépa, syntaxe : tout correspond');
process.exit(pb.length?1:0);
