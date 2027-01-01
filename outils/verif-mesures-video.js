// Les portes de la mesure des vidéos restent fermées : Leni seul, coach seul en lecture, effacement au « non ».
const fs = require('fs'), lire = f => fs.readFileSync(__dirname + '/../' + f, 'utf8');
const v = lire('supabase/functions/mesures-mac/index.ts'), i = v, s = lire('supabase/mesures-video.sql');
const T = [
  ['Leni seul', /PERMIS = \["leni@thelfmethod\.com"\];/.test(v)],
  ['dépôt refusé hors liste', i.includes('!x || !aMesurer(x)') && i.includes('PERMIS.includes(x.email)')],
  ['posing exclu', v.includes('posing')],
  ['table fermée', s.includes('enable row level security') && s.includes('revoke all on public.mesures_video') && !/grant[^;]*(insert|update)[^;]*to authenticated/.test(s)],
  ['effacement au non', s.includes("new.accepte = false and new.objet in ('execution_mac', 'sante')")]];
const ko = T.filter(t => !t[1]);
console.log(ko.length ? '✗ ' + ko.map(t => t[0]).join(', ') : '✓ mesures des vidéos : portes fermées'); process.exit(ko.length ? 1 : 0);
