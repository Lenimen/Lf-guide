// Ouvre l'app locale, connectée avec un compte fictif ; note les erreurs, les messages affichés et l'endroit du code qui écrit
module.exports=async(c,S,em)=>{const p=await c.newPage();p._err=[];p.on('pageerror',e=>p._err.push(e.message+' '+((e.stack||'').match(/index\.html[^)\s]*|:\d+:\d+/)||[''])[0]));p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))p._err.push('console: '+m.text().slice(0,200))});
 await p.route(u=>!/^(localhost|127)/.test(new URL(u).hostname)&&!/^(data|blob):/.test(u.href),r=>/academy\.html/.test(r.request().url())?r.fulfill({status:200,contentType:'text/html',body:require('fs').readFileSync(require('path').join(__dirname,'..','..','academy.html'),'utf8')}):r.abort());
 await p.addInitScript(([k,s,ec])=>{window.LF_TOUT_COACH=1;window.__ecoute=ec;if(s&&!localStorage.getItem('__pose')){localStorage.setItem(k,JSON.stringify(s));localStorage.setItem('__pose','1')}
  window.__toasts=[];
  window.__suivi=cc=>function(){const c=cc.apply(this,arguments);const site=()=>{const L=(new Error().stack||'').split('\n').slice(2).map(l=>(l.match(/localhost:\d+\/[^:]*:(\d+):(\d+)/)||[]).slice(1).join(':')).filter(Boolean);return L.find(x=>!x.startsWith(window.__ecoute+':'))||L[0]||''};
   const P=Object.getPrototypeOf(c),f=P.from;P.from=function(t){const q=f.call(this,t);['insert','update','upsert','delete'].forEach(m=>{const o=q[m];q[m]=function(){const r=o.apply(q,arguments);try{r.headers['x-site']=site()}catch(e){}return r}});return q};
   const g=P.rpc;P.rpc=function(){const r=g.apply(this,arguments);try{r.headers['x-site']=site()}catch(e){}return r};return c}},['sb-localhost-auth-token',em?S.session(em):null,require('fs').readFileSync(require('path').join(process.env.APP||require('path').join(__dirname,'..','..','app'),'index.html'),'utf8').split('\n').findIndex(l=>/function sbEcoute/.test(l))+1]);
 await p.goto('http://localhost:'+S.PORT+'/');await p.waitForTimeout(1500);
 await p.evaluate(()=>{const t=window.toast;window.toast=function(m){window.__toasts.push(String(m));return t.apply(this,arguments)}});
 return p};
