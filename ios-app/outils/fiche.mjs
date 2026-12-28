// Remplit la fiche App Store (textes, captures, âge, pays, prix, note au relecteur) depuis ios-app/fiche/, avec la clé App Store Connect.
// N'envoie RIEN à l'examen d'Apple : ce geste reste dans App Store Connect, comme le code du compte de démonstration et les coordonnées.
// Relançable : ce qui est déjà bon n'est pas refait. Usage : node outils/fiche.mjs [cle.p8] [numéro de version d'essai à rattacher]
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const [, , cleP8, build] = process.argv, { ASC_KEY_ID, ASC_ISSUER_ID } = process.env;
const dossier = new URL('../fiche/', import.meta.url), F = JSON.parse(readFileSync(new URL('fiche.json', dossier)));
const cle = createPrivateKey(readFileSync(cleP8)), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jeton = () => { const t = Math.floor(Date.now() / 1000), c = `${b64({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' })}.${b64({ iss: ASC_ISSUER_ID, iat: t, exp: t + 600, aud: 'appstoreconnect-v1' })}`; return `${c}.${sign('sha256', Buffer.from(c), { key: cle, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`; };
let rates = 0;
async function api(methode, chemin, corps) {
  const r = await fetch(`https://api.appstoreconnect.apple.com/${chemin}`, { method: methode, headers: { Authorization: `Bearer ${jeton()}`, 'Content-Type': 'application/json' }, body: corps && JSON.stringify(corps) });
  const t = await r.text(), j = t ? JSON.parse(t) : {};
  if (!r.ok) throw new Error(`${methode} ${chemin.split('?')[0]} : ${r.status} ${(j.errors || []).map(e => e.detail || e.title).join(' | ')}`);
  return j;
}
async function etape(nom, f) { try { const s = await f(); console.log(`ok  ${nom}${s ? ' : ' + s : ''}`); return s; } catch (e) { rates++; console.log(`KO  ${nom} : ${e.message}`); } }
const lien = (type, id) => ({ data: { type, id } });
const change = (type, id, attributes, relationships) => api('PATCH', `v1/${type}/${id}`, { data: { type, id, attributes, relationships } });
const cree = (type, attributes, relationships, v = 'v1') => api('POST', `${v}/${type}`, { data: { type, attributes, relationships } });

const app = (await api('GET', 'v1/apps?filter[bundleId]=com.thelfmethod.coaching')).data[0];
const version = (await api('GET', `v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS`)).data[0];
const etat = version.attributes.appVersionState || version.attributes.appStoreState;
console.log(`Version ${version.attributes.versionString}, état ${etat}`);
if (!/PREPARE_FOR_SUBMISSION|REJECTED|INVALID/.test(etat)) { console.log('Cette version n\'est plus modifiable : rien n\'est changé.'); process.exit(1); }

await etape('nom, sous-titre, confidentialité', async () => {
  const info = (await api('GET', `v1/apps/${app.id}/appInfos`)).data.find(i => !/READY_FOR_(SALE|DISTRIBUTION)/.test(i.attributes.state || i.attributes.appStoreState));
  await change('appInfos', info.id, undefined, { primaryCategory: lien('appCategories', F.categorie) });
  const l = (await api('GET', `v1/appInfos/${info.id}/appInfoLocalizations`)).data.find(x => x.attributes.locale === F.langue);
  await change('appInfoLocalizations', l.id, { name: F.nom, subtitle: F.sousTitre, privacyPolicyUrl: F.confidentialite });
  const age = (await api('GET', `v1/appInfos/${info.id}/ageRatingDeclaration`)).data;
  await etape('questions d\'âge', () => change('ageRatingDeclarations', age.id, F.age).then(() => ''));
});
await etape('version : droits, sortie à la main', () => change('appStoreVersions', version.id, { copyright: F.droits, releaseType: 'MANUAL' }).then(() => ''));
const loc = (await api('GET', `v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`)).data.find(x => x.attributes.locale === F.langue);
await etape('description et mots-clés', () => change('appStoreVersionLocalizations', loc.id, { description: F.description, keywords: F.motsCles, promotionalText: F.accroche, supportUrl: F.assistance }).then(() => ''));
await etape('captures', async () => {
  const sets = (await api('GET', `v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets`)).data;
  const set = sets.find(s => s.attributes.screenshotDisplayType === 'APP_IPHONE_67') || (await cree('appScreenshotSets', { screenshotDisplayType: 'APP_IPHONE_67' }, { appStoreVersionLocalization: lien('appStoreVersionLocalizations', loc.id) })).data;
  const la = (await api('GET', `v1/appScreenshotSets/${set.id}/appScreenshots`)).data, ordre = [];
  for (const nom of readdirSync(dossier).filter(n => /\.jpg$/.test(n)).sort()) {
    const o = readFileSync(new URL(nom, dossier)), md5 = createHash('md5').update(o).digest('hex');
    const deja = la.find(s => s.attributes.sourceFileChecksum === md5);
    if (deja) { ordre.push(deja.id); continue; }
    const s = (await cree('appScreenshots', { fileName: nom, fileSize: o.length }, { appScreenshotSet: lien('appScreenshotSets', set.id) })).data;
    for (const p of s.attributes.uploadOperations) {
      const r = await fetch(p.url, { method: p.method, headers: Object.fromEntries(p.requestHeaders.map(h => [h.name, h.value])), body: o.subarray(p.offset, p.offset + p.length) });
      if (!r.ok) throw new Error(`${nom} : envoi ${r.status}`);
    }
    await change('appScreenshots', s.id, { uploaded: true, sourceFileChecksum: md5 }); ordre.push(s.id);
  }
  for (const s of la) if (!ordre.includes(s.id)) await api('DELETE', `v1/appScreenshots/${s.id}`);
  await api('PATCH', `v1/appScreenshotSets/${set.id}/relationships/appScreenshots`, { data: ordre.map(id => ({ type: 'appScreenshots', id })) });
  return `${ordre.length} en place`;
});
await etape('note au relecteur', async () => {
  const d = await api('GET', `v1/appStoreVersions/${version.id}/appStoreReviewDetail`).catch(() => ({}));
  const a = { demoAccountRequired: true, demoAccountName: F.demo, notes: F.note };
  await (d.data ? change('appStoreReviewDetails', d.data.id, a) : cree('appStoreReviewDetails', a, { appStoreVersion: lien('appStoreVersions', version.id) }));
});
await etape('gratuite', async () => {
  const p = await api('GET', `v1/apps/${app.id}/appPriceSchedule`).catch(() => ({}));
  if (p.data) return 'déjà réglé';
  const gratuit = (await api('GET', `v1/apps/${app.id}/appPricePoints?filter[territory]=BEL&limit=200`)).data.find(x => Number(x.attributes.customerPrice) === 0);
  await api('POST', 'v1/appPriceSchedules', { data: { type: 'appPriceSchedules', relationships: { app: lien('apps', app.id), baseTerritory: lien('territories', 'BEL'), manualPrices: { data: [{ type: 'appPrices', id: '${p}' }] } } },
    included: [{ type: 'appPrices', id: '${p}', attributes: { startDate: null }, relationships: { appPricePoint: lien('appPricePoints', gratuit.id) } }] });
});
await etape('pays', async () => {
  const d = await api('GET', `v1/apps/${app.id}/appAvailabilityV2`).catch(() => ({}));
  if (d.data) return 'déjà réglés';
  // Apple veut tous les pays dans la demande, chacun ouvert ou fermé
  const tous = (await api('GET', 'v1/territories?limit=200')).data.map(t => t.id), ref = p => '${' + p + '}';
  await api('POST', 'v2/appAvailabilities', { data: { type: 'appAvailabilities', attributes: { availableInNewTerritories: false }, relationships: { app: lien('apps', app.id), territoryAvailabilities: { data: tous.map(p => ({ type: 'territoryAvailabilities', id: ref(p) })) } } },
    included: tous.map(p => ({ type: 'territoryAvailabilities', id: ref(p), attributes: { available: F.pays.includes(p) }, relationships: { territory: lien('territories', p) } })) });
  return F.pays.join(', ');
});
if (build) await etape(`version d'essai ${build} rattachée`, async () => {
  const x = (await api('GET', `v1/builds?filter[app]=${app.id}&filter[version]=${build}`)).data[0];
  if (x?.attributes.processingState !== 'VALID') throw new Error('pas encore prête chez Apple');
  await change('appStoreVersions', version.id, undefined, { build: lien('builds', x.id) });
});
console.log(rates ? `${rates} point(s) à reprendre` : 'Fiche remplie, rien n\'est envoyé à l\'examen'); process.exit(rates ? 1 : 0);
