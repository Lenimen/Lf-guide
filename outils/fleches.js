/* FLÈCHES (Leni 30/12/2026 : « Il y a 2 petites flèches, c'est bizarre ») : un menu dépliant n'a qu'une flèche.
   Branché par verif-ecrans.js sur toutes ses pages : chaque menu, liste ou bouton ouvert par un contrôle est regardé au passage.
   Compte la flèche du navigateur, celle du style (avant / après), l'icône dessinée et le caractère. Sur iPhone et Mac (Safari), la flèche du navigateur ne part qu'avec ::-webkit-details-marker{display:none} : vérifié aussi. */
function compte(){
  const out=[],nom=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+[...e.classList].slice(0,3).map(c=>'.'+c).join(''),ch=e=>[e.parentElement&&e.parentElement.parentElement,e.parentElement,e].filter(Boolean).map(nom).join(' > ');
  if(compte.n!==document.styleSheets.length){compte.n=document.styleSheets.length;compte.M=[];const lit=R=>{for(const r of R){if(r.selectorText&&/details-marker/.test(r.selectorText)&&r.style.display==='none')compte.M.push(r.selectorText.replace(/::-webkit-details-marker/g,''));else if(r.cssRules&&!(r.media&&/print/.test(r.media.mediaText)))lit(r.cssRules)}};for(const s of document.styleSheets)try{lit(s.cssRules)}catch(e){}}
  const TX=/^\s*[▸▾▼▶⌄›+×]\s*$/,pseudo=(e,k)=>{const s=getComputedStyle(e,k),c=s.content;if(!c||c==='none'||c==='normal'||s.display==='none'||s.visibility==='hidden'||s.opacity==='0')return 0;
    if(TX.test(c.replace(/^"|"$/g,'')))return 1;const n=['Top','Right','Bottom','Left'].filter(z=>parseFloat(s['border'+z+'Width'])>0&&s['border'+z+'Style']!=='none').length;return n===2&&s.transform!=='none'&&parseFloat(s.width)<=14||/svg/.test(s.backgroundImage)&&parseFloat(s.width)<=26?1:0};
  const dess=(e,r)=>[...e.querySelectorAll('svg')].filter(v=>{if(r&&v.closest('button,a,summary')!==r)return 0;const p=v.querySelectorAll('path,polyline');return p.length===1&&v.getBoundingClientRect().width>0&&/^\s*M?\s*(6[ ,]9\s*[lL]?\s*6[ ,]6|9[ ,]6\s*[lL]?\s*6[ ,]6|9[ ,]18|18[ ,]15)/i.test(p[0].getAttribute('d')||p[0].getAttribute('points')||'')}).length;
  document.querySelectorAll('summary,button,select').forEach(e=>{if(!e.getClientRects().length)return;const s=getComputedStyle(e),q=[];
    if(e.tagName==='SELECT'){const im=(s.backgroundImage.match(/url\(|linear-gradient/g)||[]).length;if(s.appearance!=='none'&&s.appearance!=='base-select'&&!e.multiple&&!(e.size>1))q.push('navigateur');if(im)q.push('fond');
      const p=e.parentElement;if(p&&p.querySelectorAll('select').length===1&&(pseudo(p,'::after')||pseudo(p,'::before')))q.push('parent');if([...p.children].some(v=>v.tagName.toLowerCase()==='svg'&&/6 9l6 6/.test(v.innerHTML)))q.push('icône')}
    else{const D=e.tagName==='SUMMARY';if(D&&s.display==='list-item'&&s.listStyleType!=='none')q.push('navigateur');for(const k of ['::before','::after'])if(pseudo(e,k))q.push(k);const n=dess(e,e);for(let i=0;i<n;i++)q.push('icône');
      [...e.children].forEach(c=>{if(c.closest('button,a,summary')===e){if(!c.children.length&&TX.test(c.textContent)&&!/[+×]/.test(c.textContent))q.push('caractère');for(const k of ['::before','::after'])if(pseudo(c,k))q.push('enfant'+k)}});
      if(D&&(q.length&&q[0]!=='navigateur'||s.listStyleType==='none')&&!compte.M.some(z=>{try{return e.matches(z)}catch(x){return 0}}))q.push('Safari')}
    if(q.length>1||q[0]==='Safari')out.push({k:ch(e),q:q.join(' + '),t:(e.textContent||'').trim().replace(/\s+/g,' ').slice(0,60)})});
  return out}
function branche(b){const D=new Map(),src='('+(C=>{if(window.__FLE)return;window.__FLE=1;const vu=new Set();let av='';setInterval(()=>{if(!document.body||document.readyState==='loading')return;const s=location.hash+innerWidth+document.body.className+document.getElementsByTagName('*').length+'.'+document.querySelectorAll('[open]').length;if(s===av)return;av=s;C().forEach(x=>{const k=x.k+x.q;if(!vu.has(k)){vu.add(k);console.debug('FLECHES '+JSON.stringify(x))}})},400)}).toString()+')('+compte.toString()+')';
  const suit=p=>{p.on('console',m=>{const t=m.text();if(t.startsWith('FLECHES '))try{const x=JSON.parse(t.slice(8));D.set(x.k.replace(/\d+/g,'0')+x.q,x)}catch(e){}});return p},np=b.newPage.bind(b),nc=b.newContext.bind(b);
  b.newContext=async o=>{const c=await nc(o);await c.addInitScript(src);const cp=c.newPage.bind(c);c.newPage=async()=>suit(await cp());return c};
  b.newPage=async o=>{const p=suit(await np(o));await p.addInitScript(src);return p};
  return {defauts:()=>[...D.values()]}}
module.exports={compte,branche};
