// Range la clé App Store Connect dans le fichier donné, quelle que soit la façon dont elle a été collée
// (avec ou sans lignes BEGIN / END, retours à la ligne perdus), puis vérifie qu'Apple l'accepte.
// N'affiche jamais son contenu : seulement si elle est utilisable.
import { createPrivateKey, sign } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const [, , fichier] = process.argv;
const { ASC_KEY_P8 = '', ASC_KEY_ID, ASC_ISSUER_ID } = process.env;
const arret = (m) => { console.error(m); process.exit(1); };

const corps = ASC_KEY_P8.replace(/\\n/g, '\n').replace(/-+\s*(BEGIN|END)[A-Z ]*-+/g, '').replace(/[^A-Za-z0-9+/=]/g, '');
if (!corps) arret('Clé : le secret ASC_KEY_P8 est vide.');
const pem = `-----BEGIN PRIVATE KEY-----\n${corps.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
let cle;
try { cle = createPrivateKey(pem); } catch { arret('Clé : le texte collé n\'est pas le contenu complet du fichier .p8.'); }
if (cle.asymmetricKeyDetails?.namedCurve !== 'prime256v1') arret('Clé : ce n\'est pas une clé App Store Connect.');
if (fichier) writeFileSync(fichier, pem, { mode: 0o600 });

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const t = Math.floor(Date.now() / 1000);
const jeton = `${b64({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' })}.${b64({ iss: ASC_ISSUER_ID, iat: t, exp: t + 300, aud: 'appstoreconnect-v1' })}`;
const signature = sign('sha256', Buffer.from(jeton), { key: cle, dsaEncoding: 'ieee-p1363' }).toString('base64url');
const r = await fetch('https://api.appstoreconnect.apple.com/v1/apps?filter[bundleId]=com.thelfmethod.coaching', { headers: { Authorization: `Bearer ${jeton}.${signature}` } });
if (!r.ok) arret(`Clé : lisible, mais Apple la refuse (réponse ${r.status}).`);
if (!(await r.json()).data?.length) arret('Clé : acceptée, mais elle ne voit pas l\'app LF Coaching.');
console.log('Clé : acceptée par Apple, l\'app LF Coaching est visible.');
