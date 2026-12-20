// node run2.js <cfg> <taille> [apercu|final]  : apercu = planche de 5 positions en PNG, final = toutes les images en webp
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=__dirname;const srv=http.createServer((q,s)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);return s.end()}s.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':f.endsWith('.json')?'application/json':f.endsWith('.png')?'image/png':'text/html'});s.end(d)})}).listen(8796);
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));
 const cfg=process.argv[2],w=+process.argv[3]||500,mode=process.argv[4]||'apercu';
 await p.goto(`http://localhost:8796/scene2.html?cfg=${cfg}&w=${w}&h=${w}`);await p.waitForFunction('window.READY',{timeout:90000});console.log(JSON.stringify(await p.evaluate('INFO')));
 const n=await p.evaluate('NFRAMES');const idx=mode==='final'?[...Array(n).keys()]:[0,Math.round((n-1)*.25),Math.round((n-1)*.5),Math.round((n-1)*.75),n-1];
 const dir=`${root}/${mode==='final'?'fin':'out2'}/${cfg}`;fs.mkdirSync(dir,{recursive:true});
 for(const i of idx){const d=await p.evaluate(([i,f])=>window.frame(window.angles(i),f?{fmt:'image/webp',q:0.8}:{}),[i,mode==='final']);fs.writeFileSync(`${dir}/${String(i).padStart(2,'0')}.${mode==='final'?'webp':'png'}`,Buffer.from(d.split(',')[1],'base64'))}
 console.log('ok',idx.join(','));await b.close();srv.close()})();
