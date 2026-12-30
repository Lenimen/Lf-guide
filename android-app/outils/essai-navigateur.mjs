/* Essai de www/ dans un navigateur, avec un faux pont Santé Connect et un faux compte : aucune donnée réelle, aucun appel au serveur.
   Usage : npm run www && npm run essai [dossier-captures] */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const {chromium} = createRequire(import.meta.url)('playwright');

const WWW = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'www'), OUT = process.argv[2] || 'captures';
fs.mkdirSync(OUT, {recursive: true});
const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2'};
const srv = http.createServer((q, r) => {
  const f = path.join(WWW, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, d) => e ? r.writeHead(404).end() : r.writeHead(200, {'content-type': MIME[path.extname(f)] || 'application/octet-stream'}).end(d));
}).listen(0);
await new Promise(ok => srv.once('listening', ok));
const URL_ = 'http://localhost:' + srv.address().port + '/';

const ko = [], verifie = (ok, quoi) => { console.log((ok ? 'ok  ' : 'KO  ') + quoi); if (!ok) ko.push(quoi); };
const b = await chromium.launch();
const p = await b.newPage({viewport: {width: 412, height: 892}, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/146.0 Mobile Safari/537.36'});
const erreurs = [], code = [];
p.on('pageerror', e => erreurs.push(e.message));
await p.route(u => u.hostname !== 'localhost', r => {
  if (['script', 'document'].includes(r.request().resourceType())) code.push(r.request().url());
  return r.abort();
});
await p.addInitScript(() => {
  window.APPELS = [];
  const etat = {disponible: true, connecte: false};
  const ecoute = {};
  window.RETOUR = x => ecoute.backButton(x || {canGoBack: true});
  window.Capacitor = {Plugins: {
    App: {addListener: (q, f) => { ecoute[q] = f; }, minimizeApp: async () => { APPELS.push(['reduit']); }},
    Filesystem: {writeFile: async o => { APPELS.push(['ecrit', o.path, o.data]); return {uri: 'file:///cache/' + o.path}; }},
    Share: {share: async o => { APPELS.push(['partage', o]); }},
    LfSante: {
      etat: async () => ({...etat}),
      installer: async () => { APPELS.push(['installer']); },
      connecter: async o => { APPELS.push(['connecter', o]); etat.connecte = true; },
      synchroniser: async () => { APPELS.push(['synchroniser']); etat.dernier = new Date().toISOString(); return {jours: {}}; },
      deconnecter: async () => { APPELS.push(['deconnecter']); etat.connecte = false; delete etat.dernier; }
    }}};
  window.ETAT = etat;
});
await p.goto(URL_); await p.waitForTimeout(1200);
await p.screenshot({path: path.join(OUT, '1-accueil.png')});
verifie(await p.evaluate(() => !!window.supabase && !!window.LF_NATIF), 'Supabase et la page native sont embarqués');
verifie(await p.evaluate(() => document.querySelector('#install').hidden), 'pas de « mets-moi sur ton écran d\'accueil »');

/* compte du relecteur d'Apple : code fixe, sans e-mail ; tout autre compte garde le code reçu par e-mail */
const demo = await p.evaluate(async () => {
  const vu = [], mdp = sb.auth.signInWithPassword;
  sb.auth.signInWithPassword = async o => { vu.push(['mdp', o.email, o.password]); return {data: {}, error: {message: 'essai'}}; };
  const saisir = (id, v) => { document.querySelector(id).value = v; };
  saisir('#cx-email', 'Demo@thelfmethod.com'); document.querySelector('#cx-form').requestSubmit(); await new Promise(r => setTimeout(r, 200));
  const demande = !document.querySelector('#cx-code').hidden;
  saisir('#cx-token', '1234567890'); document.querySelector('#cx-code').requestSubmit(); await new Promise(r => setTimeout(r, 200));
  const autre = await sb.auth.signInWithOtp({email: 'autre@exemple.com'}).catch(e => ({error: e}));
  sb.auth.signInWithPassword = mdp; document.querySelector('#cx-retour').click();
  return {demande, vu, autre: !!autre.error};
});
verifie(demo.demande && demo.vu.length === 1 && demo.vu[0].join() === 'mdp,demo@thelfmethod.com,1234567890' && demo.autre, 'compte du relecteur : code fixe, les autres comptes passent par l\'e-mail');

/* un élève fictif, avec son accord santé */
await p.evaluate(() => {
  const ecrit = [];
  window.ECRIT = ecrit;
  const t = nom => { const o = {}; for (const k of ['select', 'eq', 'order', 'limit', 'gte', 'lte', 'in', 'is', 'not', 'or', 'neq', 'like', 'range', 'delete']) o[k] = () => o;
    o.upsert = v => { ecrit.push([nom, 'upsert', v]); return o; }; o.insert = v => { if (window.PANNE === nom) { o.then = (ok, e) => Promise.resolve({data: null, error: {message: 'essai'}}).then(ok, e); return o; } ecrit.push([nom, 'insert', v, APPELS.length]); return o; }; o.update = v => { ecrit.push([nom, 'update', v]); return o; };
    o.maybeSingle = () => { o.un = 1; return o; }; o.then = (ok, e) => Promise.resolve({data: o.un ? null : [], error: null}).then(ok, e); return o; };
  sb.from = nom => { const o = t(nom); if (nom === 'reglages') { const s = o.maybeSingle; o.maybeSingle = () => { s(); o.then = (ok, e) => Promise.resolve({data: {types: {}, frequence: 'jour', push: null, push_ios: window.ECRIT.filter(x => x[0] === 'reglages' && 'push_ios' in x[2]).at(-1)?.[2].push_ios || null}, error: null}).then(ok, e); return o; }; } return o; };
  Object.defineProperty(sb, 'functions', {value: {invoke: async (f, o) => { APPELS.push([f, o.body]); return {data: {ok: true}}; }}});
  sb.rpc = async () => ({data: null, error: null});
  MOI = {role: 'eleve', email: 'eleve@exemple.com', eleve: {prenom: 'Alex', test: true}};
  document.body.dataset.role = 'eleve';
});
await p.evaluate(() => { location.hash = '#parametres'; }); await p.waitForTimeout(500);
await p.evaluate(() => { document.querySelector('#pa-d-sante > summary').click(); paSante(); }); await p.waitForTimeout(600);
await p.screenshot({path: path.join(OUT, '2-sante-avant.png')});
verifie(await p.evaluate(() => { const t = document.querySelector('#pa-sante').textContent; return t.includes('Connecter Santé Connect') && t.includes('gardées pendant ton accompagnement, puis 12 mois') && !!document.querySelector('#pa-sante a[href="https://app.thelfmethod.com/confidentialite.html"]') && !APPELS.some(a => a[0] === 'connecter'); }), 'accord affiché avant toute connexion, avec le lien de confidentialité');
await p.evaluate(() => document.querySelector('[data-natif-sante=non]').click()); await p.waitForTimeout(200);
verifie(await p.evaluate(() => !document.querySelector('dialog.iu-pop') && !APPELS.some(a => a[0] === 'connecter') && !ECRIT.some(e => e[0] === 'consentements')), '« Non merci » : rien n\'est connecté ni écrit');
await p.evaluate(() => { document.querySelector('#pa-d-sante > summary').click(); window.PANNE = 'consentements'; document.querySelector('[data-natif-sante=go]').click(); }); await p.waitForTimeout(400);
verifie(await p.evaluate(() => !APPELS.some(a => a[0] === 'connecter')), 'accord non enregistré : la fenêtre d\'Android ne s\'ouvre pas');
await p.evaluate(() => { window.PANNE = null; document.querySelector('[data-natif-sante=go]').click(); }); await p.waitForTimeout(500);
verifie(await p.evaluate(() => { const l = ECRIT.find(e => e[0] === 'consentements'), i = APPELS.findIndex(a => a[0] === 'connecter'); return !!l && i >= 0 && l[3] <= i && l[2].objet === 'sante_connect' && l[2].version === 1 && l[2].accepte === true && l[2].email === 'eleve@exemple.com'; }), '« J\'accepte » : la ligne « oui » est écrite avant la fenêtre d\'Android');
await p.screenshot({path: path.join(OUT, '3-sante-connecte.png')});
const r = await p.evaluate(async () => {
  const c = APPELS.find(a => a[0] === 'connecter')?.[1], j = ECRIT.find(e => e[0] === 'sante_jetons')?.[2];
  const h = c && Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(c.jeton)))).map(x => x.toString(16).padStart(2, '0')).join('');
  return {url: c?.url, long: c?.jeton.length, accord: !!h && h === j?.jeton_hash, clair: JSON.stringify(ECRIT).includes(c?.jeton), sync: APPELS.some(a => a[0] === 'synchroniser')};
});
verifie(/^https:.*\/functions\/v1\/sante-raccourci$/.test(r.url || '') && r.long === 32, 'le pont reçoit l\'adresse et un code de 32 caractères');
verifie(r.accord && !r.clair, 'le serveur reçoit l\'empreinte du même code, jamais le code');
verifie(r.sync, 'premier envoi lancé juste après la connexion');
await p.evaluate(() => document.querySelector('[data-natif-sante=stop]').click()); await p.waitForTimeout(400);
verifie(await p.evaluate(() => APPELS.at(-1)[0] === 'deconnecter' && ECRIT.some(e => e[0] === 'sante_jetons' && e[1] === 'update')), 'déconnecter arrête le téléphone et annule le code côté serveur');
verifie(await p.evaluate(() => { const l = ECRIT.filter(e => e[0] === 'consentements').at(-1)[2]; return l.objet === 'sante_connect' && l.accepte === false; }), 'déconnecter écrit la ligne « non »');
await p.evaluate(() => { APPELS.length = 0; const avant = RG, test = MOI.eleve.test; MOI.eleve.test = false; RG = {version: RG_V, accepte: false}; paSante(); RG = avant; MOI.eleve.test = test; });
verifie(await p.evaluate(() => APPELS.some(a => a[0] === 'deconnecter')), 'accord santé retiré : l\'iPhone arrête de lire');

/* Santé Connect à installer (Android 13 et avant) */
await p.evaluate(() => { ETAT.disponible = false; ETAT.aInstaller = true; paSante(); }); await p.waitForTimeout(300);
await p.evaluate(() => document.querySelector('[data-natif-sante=installer]').click()); await p.waitForTimeout(300);
verifie(await p.evaluate(() => APPELS.some(a => a[0] === 'installer')), 'Santé Connect absent : le Play Store est proposé');
verifie(await p.evaluate(() => document.querySelector('#pa-d-sante > summary b').textContent === 'Santé Connect' && !/Apple Santé/.test(document.querySelector('#pa-d-sante').textContent)), 'la rubrique dit Santé Connect, pas Apple Santé');

/* notifications : pas encore sur Android */
await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.querySelector('#pa-d-notif').open = true; pushRendu(); });
verifie(await p.evaluate(() => /indisponibles/.test(document.querySelector('#pa-push-t').textContent) && !document.querySelector('#pa-push-b button')), 'notifications : annoncées absentes, aucun bouton mort');

/* bouton retour d'Android */
await p.evaluate(() => { location.hash = '#accueil'; }); await p.waitForTimeout(200);
await p.evaluate(() => { location.hash = '#parametres'; }); await p.waitForTimeout(300);
await p.evaluate(() => { const d = document.createElement('dialog'); d.id = 'essai-d'; document.body.appendChild(d); d.showModal(); RETOUR(); }); await p.waitForTimeout(200);
verifie(await p.evaluate(() => !document.querySelector('#essai-d').open && location.hash === '#parametres'), 'retour : ferme d\'abord la fenêtre ouverte');
await p.evaluate(() => RETOUR()); await p.waitForTimeout(400);
verifie(await p.evaluate(() => location.hash === '#accueil'), 'retour : page précédente');
await p.evaluate(() => RETOUR({canGoBack: false})); await p.waitForTimeout(200);
verifie(await p.evaluate(() => APPELS.some(a => a[0] === 'reduit')), 'retour à l\'accueil : l\'app passe à l\'arrière-plan');

await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); location.hash = '#paiements'; }); await p.waitForTimeout(500);
verifie(await p.evaluate(() => location.hash !== '#paiements' && ![...document.querySelectorAll('a[href="#paiements"]')].some(a => a.offsetParent)), 'aucune entrée visible vers les paiements');
await p.evaluate(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['x'])); a.download = 'essai.pdf'; a.click(); }); await p.waitForTimeout(300);
verifie(await p.evaluate(() => APPELS.some(a => a[0] === 'ecrit' && a[1] === 'partage/essai.pdf' && a[2] === btoa('x')) && APPELS.some(a => a[0] === 'partage' && a[1].files[0] === 'file:///cache/partage/essai.pdf')), 'un téléchargement écrit le fichier et ouvre la feuille de partage');
await p.evaluate(() => { location.hash = '#formation'; }); await p.waitForTimeout(1500);
verifie(await p.evaluate(() => document.querySelector('#lf-root')?.dataset.ok === '1'), 'la formation s\'ouvre depuis l\'app, sans réseau');
await p.screenshot({path: path.join(OUT, '4-formation.png')});
verifie(!code.length, 'aucun script demandé à Internet' + (code.length ? ' : ' + code.join(', ') : ''));
verifie(!erreurs.length, 'aucune erreur dans la page' + (erreurs.length ? ' : ' + [...new Set(erreurs)].join(' | ') : ''));
await b.close(); srv.close();
console.log(ko.length ? '\nÉCHEC : ' + ko.length : '\nTout est bon');
process.exit(ko.length ? 1 : 0);
