/* LISIBILITÉ (22/12/2026) : le verdict du test est resté dix jours écrit crème sur crème sans que personne ne le voie.
   Ce module mesure le contraste de chaque texte affiché, en mode clair ET en mode sombre, dans l'app et dans la page d'outil qu'elle contient.
   verif-ecrans.js le branche sur toutes ses pages : chaque écran, fenêtre, message ou champ ouvert par un contrôle est mesuré au passage.
   Seuil : 3 (en dessous, on ne lit pas). Boutons désactivés, textes sur photo et textes effacés exprès (opacité) sont laissés de côté.
   Un nouveau défaut : regarder l'image avant de corriger. Un faux défaut s'ajoute dans SAUF, avec sa raison. */
const SEUIL=3;
/* faux défauts connus : [expression sur « chemin | texte », raison] */
const SAUF=[
  [/ \| ■$/,'carré de couleur d\'une légende : il reprend la teinte de la courbe, le mot est écrit à côté'],
];

/* s'exécute dans la page ; rend [{m:'clair'|'sombre',r:contraste,k:chemin,t:texte,v:vue,c:couleurs}] */
function mesure(opt){
  opt=opt||{};const seuil=opt.seuil||3,out=[],B=document.body;if(!B||/^coach/.test(B.dataset.vue||'')&&B.dataset.role!=='coach')return out;/* une vue du coach ouverte sous un autre rôle n'existe que dans les contrôles */
  const cv=mesure.cv||(mesure.cv=document.createElement('canvas').getContext('2d',{willReadFrequently:true})),C=mesure.C||(mesure.C=new Map());
  const P=s=>{let v=C.get(s);if(v)return v;const m=/^rgba?\(/.test(s)&&s.match(/[\d.]+/g);if(m)v=[+m[0],+m[1],+m[2],m[3]===undefined?1:+m[3]];
    else{cv.clearRect(0,0,1,1);cv.fillStyle='rgba(0,0,0,0)';cv.fillStyle=s;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;v=[d[0],d[1],d[2],d[3]/255]}C.set(s,v);return v};
  const sur=(h,b)=>[0,1,2].map(i=>h[i]*h[3]+b[i]*(1-h[3])).concat(1);
  const L=c=>{const q=c.slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4)});return .2126*q[0]+.7152*q[1]+.0722*q[2]};
  const R=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
  const nom=e=>e.id?'#'+e.id:e.tagName.toLowerCase()+[...e.classList].slice(0,3).map(c=>'.'+c).join('');
  const chemin=e=>{const o=[];for(let x=e;x&&x!==x.ownerDocument.body&&o.length<4;x=x.parentElement){o.unshift(nom(x));if(x.id)break}return o.join(' > ')};
  /* couches d'un fond : couleur, plus un dégradé (gardé avec tous ses tons : on lit si l'un d'eux au moins donne le contraste) ; une image = inconnu */
  const fond=(cs)=>{const l=[P(cs.backgroundColor)],im=cs.backgroundImage;if(im&&im!=='none'){const g=im.replace(/url\([^)]*\)/g,'');
      if(/url\(/.test(im)&&!/svg\+xml/.test(im))return null;const k=/gradient/.test(g)&&!/no-repeat/.test(cs.backgroundRepeat)&&g.match(/(rgba?|color|oklab|oklch|hsla?)\([^()]*\)/g);
      if(k)l.push(Object.assign([128,128,128,1],{tons:k.map(P)}))}return l};
  /* photos : copie de la page au moment du défaut (sans les scripts), que outils/lisible-photos.js affiche ensuite pour la regarder */
  const photo=(d,e,mode,k,cadre)=>{const n=mode+' '+k.replace(/\d+/g,'0'),V=window.__LISP=window.__LISP||new Set();if(V.has(n))return;V.add(n);e.setAttribute('data-lis','1');const c=d.documentElement.cloneNode(true);e.removeAttribute('data-lis');c.querySelectorAll('script,iframe').forEach(x=>x.remove());
    console.debug('LISPHOTO '+JSON.stringify({n:n,l:cadre?390:innerWidth,h:'<!doctype html>'+c.outerHTML}))};
  const APPLI=!!document.getElementById('v-accueil');
  const doc=(d,mode,cadre)=>{const w=d.defaultView,G=new Map(),cs=e=>{let v=G.get(e);if(!v)G.set(e,v=w.getComputedStyle(e));return v};
    const st=d.createElement('style');st.textContent='*,*::before,*::after{transition:none!important}';d.head.appendChild(st);
    const base=mode==='clair'?[235,227,208,1]:[25,46,51,1];
    /* fond réel sous e : du plus proche au plus lointain jusqu'à une couche pleine */
    const sous=e=>{const c=[];let x=e;for(;x;x=x.parentElement){const s=cs(x);{const f=fond(s);if(!f)return null;let plein=false;for(let i=f.length-1;i>=0;i--)if(f[i][3]>0){c.push(f[i]);if(f[i][3]>=.99&&!(f[i].tons&&f[i].tons.some(t=>t[3]<.99))){plein=true;break}}if(plein)break}
        if(s.position==='absolute'||s.position==='fixed'||s.position==='relative'){/* un frère posé dessous (barre, pastille, photo) */const p=x.parentElement;if(p&&p.childElementCount<40){const r=e.getBoundingClientRect(),mx=r.x+r.width/2,my=r.y+r.height/2;
          for(let y=x.previousElementSibling;y;y=y.previousElementSibling){const sy=cs(y);if(sy.position==='static'||sy.display==='none'||sy.visibility==='hidden')continue;const q=y.getBoundingClientRect();if(q.left<=mx&&q.right>=mx&&q.top<=my&&q.bottom>=my){if(/^(IMG|VIDEO|CANVAS|IFRAME)$/.test(y.tagName))return null;const f=fond(sy);if(!f)return null;f.reverse().forEach(z=>z[3]>0&&c.push(z))}}}}}
      let F=[base];c.reverse().forEach(h=>{const T=h.tons||[h];F=T.length>1?[].concat(...T.slice(0,6).map(t=>F.slice(0,4).map(b=>sur(t,b)))):F.map(b=>sur(T[0],b))});return F};
    /* pastille qui glisse sous un onglet : ::before ou ::after d'un parent, posé derrière le texte */
    const pastille=e=>{const r=e.getBoundingClientRect(),mx=r.x+r.width/2,my=r.y+r.height/2;for(let p=e.parentElement,n=0;p&&n<3;p=p.parentElement,n++)for(const q of ['::before','::after']){const z=w.getComputedStyle(p,q);if(z.content==='none'||z.position!=='absolute'||+z.opacity<.5)continue;const c=P(z.backgroundColor);if(c[3]<.5)continue;
        const b=p.getBoundingClientRect(),m=new w.DOMMatrix(z.transform==='none'?'':z.transform),x=b.x+p.clientLeft+parseFloat(z.left)+m.e,y=b.y+p.clientTop+parseFloat(z.top)+m.f;if(x<=mx&&x+parseFloat(z.width)>=mx&&y<=my&&y+parseFloat(z.height)>=my)return c}return null};
    const W=d.createTreeWalker(d.body,1);let e;const vus=new Set();
    while(e=W.nextNode()){const tg=e.tagName;if(/^(SCRIPT|STYLE|TEMPLATE|OPTION|NOSCRIPT)$/.test(tg))continue;
      let t='',ps=null;for(const n of e.childNodes)if(n.nodeType===3&&n.data.trim()){t=n.data.trim();break}
      if(/^(INPUT|TEXTAREA|SELECT)$/.test(tg)){if(/^(checkbox|radio|range|hidden|color|file)$/.test(e.type))continue;t=tg==='SELECT'?((e.options[e.selectedIndex]||{}).text||''):e.value;if(!t&&e.placeholder){t=e.placeholder;ps='::placeholder'}}
      if(!t||/^[\s·|•\u200b-]*$/.test(t))continue;
      const svg=!!e.ownerSVGElement;const s=cs(e);const vu=e.getClientRects().length>0&&s.visibility!=='hidden';if(!vu&&!opt.caches)continue;
      if(vu){const r=e.getBoundingClientRect();if(r.width<2||r.height<2)continue}
      if(e.disabled||e.closest('[disabled],[aria-disabled=true]'))continue;
      if(parseFloat(s.fontSize)<1)continue;
      /* v487 (règle de Leni, 11/12, 12/12, redite le 24/12) : côté élève, une action n'est jamais un texte souligné ni un simple texte. Sorties discrètes permises : Passer, Se déconnecter, Signaler un bug */
      if(vu&&!cadre&&APPLI&&B.dataset.role!=='coach'){const c=e.closest('button,[role=button],summary,a.lien[href^="#"]');if(c&&!c.matches('#vs-passer,#bug-btn,[data-deco],[data-cs-passe]')){let u='';for(let x=e;;x=x.parentElement){if(/underline/.test(cs(x).textDecorationLine))u='texte souligné';if(x===c)break}
        const z=cs(c);if(!u&&c.classList.contains('lien')&&!parseFloat(z.borderTopWidth)&&P(z.backgroundColor)[3]<.05)u='texte seul';if(u){const k=chemin(c);if(!vus.has(u+k)){vus.add(u+k);out.push({m:mode,s:u,r:0,k:k,t:t.replace(/\s+/g,' ').slice(0,50),v:B.dataset.role+' '+location.hash,c:u,h:0})}}}}
      let op=1;for(let x=e;x;x=x.parentElement){const o=+cs(x).opacity;if(o<1&&cs(x).animationName==='none'&&!(x.closest('#ja-colle')))op*=o}/* une apparition en cours compte comme finie ; #ja-colle : la barre des calories apparaît au fil du défilement, on la mesure pleine */if(op<.35)continue;/* effacé exprès */
      if((s.webkitTextFillColor||'').replace(/\s/g,'')==='rgba(0,0,0,0)')continue;
      const cc=ps?w.getComputedStyle(e,ps):s,co=P(svg?(s.fill==='none'?s.stroke:s.fill):cc.color).slice();co[3]*=op*(ps?+cc.opacity:1);
      const F=sous(e);if(!F)continue;let bg=F[0],r=0;F.forEach(f=>{const q=R(sur(co,f),f);if(q>r){r=q;bg=f}});
      if(svg&&r<seuil){/* texte d'un dessin : posé sur une forme du même dessin ? */const q=e.getBoundingClientRect(),mx=q.x+q.width/2,my=q.y+q.height/2;let z=null;for(const f of e.ownerSVGElement.querySelectorAll('rect,circle,path,ellipse,polygon')){if(!(f.compareDocumentPosition(e)&4))continue;const k=f.getBoundingClientRect();if(k.left<=mx&&k.right>=mx&&k.top<=my&&k.bottom>=my&&cs(f).fill!=='none')z=f}if(z){const zc=P(cs(z).fill).slice();zc[3]*=+cs(z).opacity*+cs(z).fillOpacity;bg=sur(zc,bg);r=R(sur(co,bg),bg)}}
      if(r<seuil&&vu){const z=pastille(e);if(z){bg=sur(z,bg);r=R(sur(co,bg),bg)}}
      if(r>=2&&!/[\p{L}\d]/u.test(t))continue;/* un simple signe (tiret, chevron) peut être discret */
      if(r<seuil){const k=(cadre?cadre+' ':'')+chemin(e)+(ps||''),u=k+'|'+t.slice(0,20);if(vus.has(u))continue;vus.add(u);if(opt.photos)photo(d,e,mode,k,cadre);out.push({m:mode,r:+r.toFixed(2),k:k,t:t.replace(/\s+/g,' ').slice(0,50),v:B.dataset.role+' '+location.hash,c:'texte '+co.map((x,i)=>i<3?Math.round(x):+x.toFixed(2)).join(',')+' sur '+bg.slice(0,3).map(Math.round).join(','),h:vu?0:1})}}
    st.remove()};
  const av=B.classList.contains('clair'),pose=c=>{B.classList.toggle('clair',c);try{if(window.outilTheme)outilTheme()}catch(e){}};
  for(const c of APPLI?[av,!av]:[!!opt.clair]){if(APPLI&&c!==B.classList.contains('clair'))pose(c);const m=c?'clair':'sombre';doc(document,m,'');
    document.querySelectorAll('iframe:not(.html2canvas-container)').forEach(f=>{try{const d=f.contentDocument;if(d&&d.body&&d.head&&f.getClientRects().length)doc(d,m,'['+((f.getAttribute('src')||f.id||'cadre').split('?')[0]+(f.contentWindow.location.pathname||'')).slice(-40)+']')}catch(e){}})}
  if(APPLI&&B.classList.contains('clair')!==av)pose(av);
  return out}

/* branche la mesure sur un navigateur Playwright : chaque page mesure ce qu'elle montre, à chaque changement d'écran. Rend {defauts:()=>[...]} */
function branche(b,opt){opt=opt||{};const D=new Map(),pris=x=>{const s=x.k+' | '+x.t;if(SAUF.some(q=>q[0].test(s)))return;const k=x.m+' '+x.k.replace(/\d+/g,'0');if(!D.has(k))D.set(k,x);else D.get(k).n=(D.get(k).n||1)+1};
  const src='('+((M,o)=>{if(window!==top||window.__LIS)return;window.__LIS=1;const vu=new Set();let av='';const f=z0=>{if(!document.body||document.readyState==='loading'||document.hidden)return;const s=location.hash+document.body.innerText.length+'.'+document.body.getElementsByTagName('*').length+document.body.className+document.querySelectorAll('[open]').length;const fr=document.getElementById('outil-frame');let z='';try{z=fr&&fr.contentDocument.body.innerText.length}catch(e){}if(s+z===av&&z0!==1)return;av=s+z;
      M(o).forEach(x=>{const k=x.m+x.k+x.t;if(vu.has(k))return;vu.add(k);console.debug('LISIBLE '+JSON.stringify(x))})};setInterval(f,o.pas||400);window.lisMesure=()=>f(1)}).toString()+')('+mesure.toString()+','+JSON.stringify(Object.assign({seuil:SEUIL},opt))+')';
  const suit=p=>{p.on('console',m=>{const t=m.text();try{if(t.startsWith('LISIBLE '))pris(JSON.parse(t.slice(8)));else if(t.startsWith('LISPHOTO ')&&opt.photos){const x=JSON.parse(t.slice(9)),f=require('path').join(opt.photos,x.l+'_'+x.n.replace(/[^\w.#-]+/g,'_').slice(-140)+'.html');if(!require('fs').existsSync(f))require('fs').writeFileSync(f,x.h)}}catch(e){}});return p};
  const np=b.newPage.bind(b),nc=b.newContext.bind(b);
  b.newContext=async o=>{const c=await nc(o);await c.addInitScript(src);const cp=c.newPage.bind(c);c.newPage=async()=>suit(await cp());return c};
  b.newPage=async o=>{const p=suit(await np(o));await p.addInitScript(src);return p};
  return {defauts:()=>[...D.values()]}}
module.exports={mesure,branche,SEUIL,SAUF};
