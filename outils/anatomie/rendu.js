const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root='/tmp/rend';const srv=http.createServer((q,s)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);return s.end()}s.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':f.endsWith('.json')?'application/json':'text/html'});s.end(d)})}).listen(8795);
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage();p.on('console',m=>console.log('C',m.text()));p.on('pageerror',e=>console.log('ERR',e.message));
 const qs=process.argv[2]||'';const poses=JSON.parse(process.argv[3]||'[[0,0]]');const pre=process.argv[4]||'t';
 await p.goto('http://localhost:8795/scene.html?'+qs);await p.waitForFunction('window.READY',{timeout:60000});
 console.log(JSON.stringify(await p.evaluate('INFO')));
 for(let i=0;i<poses.length;i++){const r=await p.evaluate(([a,c,f])=>window.frame(a,c,f?{fmt:'image/webp',q:0.8}:{}),[...poses[i],process.argv[5]]);fs.writeFileSync(`${root}/${process.argv[5]?'fr':'out'}/${pre}${String(i).padStart(2,'0')}.${process.argv[5]?'webp':'png'}`,Buffer.from(r.data.split(',')[1],'base64'));console.log(poses[i],'len',r.len.toFixed(1),r.o.map(Math.round),r.n.map(Math.round))}
 await b.close();srv.close()})();
