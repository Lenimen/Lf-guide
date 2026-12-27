/* Fabrique www/ (la page embarquée dans l'app iPhone) à partir de app/, sans toucher à la version web.
   Même assemblage que .github/workflows/app-pages.yml, plus : bibliothèques embarquées (Apple 2.5.2 : pas de code téléchargé), formation embarquée, natif.js et natif.css.
   Chaque remplacement attendu qui ne se trouve plus dans app/index.html arrête la fabrication : mieux vaut un échec ici qu'une app cassée. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url)), IOS = path.join(ICI, '..'), DEPOT = path.join(IOS, '..'), WWW = path.join(IOS, 'www');
const copie = (de, vers) => { fs.mkdirSync(path.dirname(vers), {recursive: true}); fs.cpSync(de, vers, {recursive: true}); };

fs.rmSync(WWW, {recursive: true, force: true});
copie(path.join(DEPOT, 'app'), WWW);
for (const f of ['LISEZ-MOI.md', 'sw.js', 'manifest.webmanifest', 'tuto-app-lf.mp4']) fs.rmSync(path.join(WWW, f), {force: true});
for (const f of fs.readdirSync(DEPOT)) {
  if (/^(guide|mensurations|potentiel|posing|scene|res-.*)\.html$/.test(f) || f === 'res-photos-miniature.jpg') copie(path.join(DEPOT, f), path.join(WWW, 'guides', f));
}
copie(path.join(DEPOT, 'academy.html'), path.join(WWW, 'academy.html'));

const LIBS = {
  'supabase.js': '@supabase/supabase-js/dist/umd/supabase.js',
  'html2canvas.min.js': 'html2canvas/dist/html2canvas.min.js',
  'jspdf.umd.min.js': 'jspdf/dist/jspdf.umd.min.js',
  'zxing-browser.min.js': '@zxing/browser/umd/zxing-browser.min.js'
};
for (const [nom, src] of Object.entries(LIBS)) copie(path.join(IOS, 'node_modules', src), path.join(WWW, 'natif', nom));
for (const f of ['natif.js', 'natif.css']) copie(path.join(IOS, 'natif', f), path.join(WWW, 'natif', f));

let h = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const version = (fs.readFileSync(path.join(DEPOT, 'app', 'sw.js'), 'utf8').match(/VERSION='([^']+)'/) || [])[1];
const remplace = (de, vers) => {
  if (!h.includes(de)) { console.error('Introuvable dans app/index.html : ' + de); process.exit(1); }
  h = h.split(de).join(vers);
};
remplace('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js', 'natif/supabase.js');
remplace('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'natif/html2canvas.min.js');
remplace('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'natif/jspdf.umd.min.js');
remplace('https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/umd/zxing-browser.min.js', 'natif/zxing-browser.min.js');
remplace('https://raw.githubusercontent.com/Lenimen/Lf-guide/main/academy.html', 'academy.html');
remplace('https://cdn.jsdelivr.net/gh/Lenimen/Lf-guide@main/academy.html', 'academy.html');
/* avant tout le reste : la page se sait installée (pas de « ajoute-moi à l'écran d'accueil ») */
remplace('<head>', '<head>\n<script>window.LF_NATIF=' + JSON.stringify(version) + ';try{Object.defineProperty(navigator,"standalone",{value:true})}catch(e){}</script>');
remplace('<!--shell-->\n</body>', '<link rel="stylesheet" href="natif/natif.css">\n<script src="natif/natif.js"></script>\n<!--shell-->\n</body>');
/* marges de l'écran : la valeur donnée par l'iPhone prend le relais quand WebKit laisse env() à zéro */
const marges = t => t.replace(/env\(\s*safe-area-inset-(top|right|bottom|left)\s*(?:,\s*0(?:px)?\s*)?\)/g, 'max(env(safe-area-inset-$1,0px),var(--sa-$1,0px))');
h = marges(h);
if (/env\(safe-area-inset-\w+(?!\w*,0px\),var\(--sa-)/.test(h)) { console.error('Une marge d\'écran n\'a pas été reprise'); process.exit(1); }
h = h.replace(/<link rel="manifest"[^>]*>\n?/, '');
fs.writeFileSync(path.join(WWW, 'index.html'), h);
console.log('www/ prêt depuis ' + version);
