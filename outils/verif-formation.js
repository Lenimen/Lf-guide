// Contrôle de la formation : standard minimum par leçon (voir formation/REGLES-REDACTION-FORMATION.md).
// Usage : node outils/verif-formation.js [P|C|A|E|S|all] [--bloquant]
const fs=require('fs');
const src=fs.readFileSync(__dirname+'/../academy.html','utf8');
const t0=src.indexOf('var TOOLS'), a=src.indexOf('var MODULES={'), b=src.indexOf('var ORDER=');
const MODULES=new Function((t0>-1&&t0<a?src.slice(t0,a):'')+src.slice(a,b).replace('var MODULES=','return ')+';').call(null)||{};
const arg=process.argv[2]||'all', bloquant=process.argv.includes('--bloquant');
const MOTS_MIN=70, MOTS_MIN_S=130; // S = science : vraies leçons qui enseignent (Leni 17/12) ; // texte hors quiz ; les leçons Action (action:true) sont exemptées
const PQ=/pourquoi|parce que|car |puisque|afin de|ce qui permet|c'est pour|donc|sinon|ce qui explique|raison/i;
const BAN=[/serrer plus fort/i,/prot[èe]ge ton muscle/i,/kiff/i,/broscience/i,/ligne du temps/i,/maillot/i,/short de bain/i,/craqu/i,/Belgique et France/i,/grille de C0/i];
let problemes=0, avert=0;
for(const k in MODULES){
  const M=MODULES[k]; if(arg!=='all'&&M.code[0]!==arg.toUpperCase()&&k!==arg) continue;
  /* 20/12 : chaque module porte son résumé de fin, 5 à 8 points (go de Leni). */
  if(!Array.isArray(M.resume)||M.resume.length<5||M.resume.length>8){console.log('  (erreur) '+M.code+' : résumé de fin de module absent ou hors 5 à 8 points');problemes++}
  (M.lessons||[]).forEach((l,i)=>{
    const txt=(l.html||'').replace(/<[^>]+>/g,' ').replace(/&[a-z]+;/g,' ');
    const mots=txt.split(/\s+/).filter(Boolean).length+(l.check?l.check.join(' ').split(/\s+/).length:0)+(l.after?l.after.replace(/<[^>]+>/g,' ').split(/\s+/).length:0);
    const err=[], warn=[];
    if(!l.action&&!l.vids&&!l.loom&&mots<(M.code[0]==='S'?MOTS_MIN_S:MOTS_MIN)) err.push('courte ('+mots+' mots)');
    if(!l.action&&!l.vids&&!l.loom&&!PQ.test(txt+' '+(l.after||''))) err.push('pas de « pourquoi »');
    if(!l.action&&!l.vids&&!l.loom&&!l.quiz&&!l.check&&!l.builder) err.push('ni quiz ni liste à cocher');
    BAN.forEach(r=>{if(r.test(txt+' '+JSON.stringify(l.quiz||''))) err.push('mot à éviter '+r)});
    if(l.quiz){ if(l.quiz.o.length<3) err.push('quiz < 3 réponses'); if(l.quiz.a<0||l.quiz.a>=l.quiz.o.length) err.push('quiz : bonne réponse invalide');
      const L=l.quiz.o.map(x=>x.length); if(L[l.quiz.a]>=Math.max(...L)*1.0 && L[l.quiz.a]>1.6*Math.min(...L)) warn.push('quiz : la bonne réponse est la plus longue'); }
    if(warn.length){avert+=warn.length; console.log('  (avertissement) '+M.code+'.'+(i+1)+' : '+warn.join(' ; '));}
    if(l.inline&&l.builder&&((l.html||'').match(/<\/li>/g)||[]).length<l.builder.length) err.push('exercice : moins de lignes <li> que de cadres à remplir (cadres invisibles)');
    /* 28/12 : un tableau de 3 colonnes ou plus se lit ligne par ligne sur téléphone (classe « pile », titres dans <thead>, lignes dans <tbody>) ;
       en colonnes, à 390 px, chaque case tient 2 ou 3 mots par ligne (Leni, 28/12/2026, sur la capture de P04.2 : « La mise en page. »). */
    ((l.html||'')+(l.after||'')).replace(/<table([^>]*)>([\s\S]*?)<\/table>/g,(_,at,corps)=>{
      const col=Math.max(0,...(corps.match(/<tr[\s\S]*?<\/tr>/g)||[]).map(r=>(r.match(/<t[dh][\s>]/g)||[]).length));
      if(col>=3&&!(/class=['"][^'"]*\bpile\b/.test(at)&&corps.includes('<thead>')&&corps.includes('<tbody>'))) err.push('tableau de '+col+' colonnes sans la classe « pile », ou sans <thead> et <tbody> : illisible sur téléphone');
    });
    if(err.length){problemes+=err.length; console.log(M.code+'.'+(i+1)+' « '+l.t+' » : '+err.join(' ; '));}
  });
}
/* 20/12 : le code de la page doit se lire sans erreur de syntaxe (un commit cassé était passé : lfaOpen n'existait plus). */
(src.match(/<script[^>]*>([\s\S]*?)<\/script>/g)||[]).forEach(function(b,i){var c=b.replace(/^<script[^>]*>/,'').replace(/<\/script>$/,'');if(/^<script[^>]*type=['"]?(application\/ld\+json|module)/.test(b))return;try{new Function(c)}catch(e){console.log('  (erreur) script '+(i+1)+' : syntaxe : '+e.message);problemes++}});
console.log((avert?avert+' avertissement(s) de quiz. ':'')+(problemes?('PROBLÈMES '+problemes):'FORMATION OK'));
if(bloquant&&problemes) process.exit(1);
