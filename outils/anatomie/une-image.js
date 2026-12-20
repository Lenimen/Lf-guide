const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const root=__dirname;const srv=http.createServer((q,s)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);return s.end()}s.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.png')?'image/png':'application/json'});s.end(d)})}).listen(8797);
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const outdir=process.argv[2],w=+process.argv[3];fs.mkdirSync(outdir,{recursive:true});
 for(const cfg of process.argv.slice(4)){const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));await p.goto(`http://localhost:8797/scene2.html?cfg=${cfg}&w=${w}&h=${w}`);await p.waitForFunction('window.READY',{timeout:120000});
  const d=await p.evaluate(()=>window.frame({hip:0,knee:0},{}));fs.writeFileSync(`${outdir}/${cfg}.png`,Buffer.from(d.split(',')[1],'base64'));console.log('ok',cfg);await p.close()}
 await b.close();srv.close()})();
