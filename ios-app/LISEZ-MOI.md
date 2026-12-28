# App iPhone LF Coaching

La page de `app/` embarquée dans une vraie app iPhone (Capacitor 9), avec la lecture directe d'Apple Santé. La version web n'est pas touchée : tout ce qui est propre à l'iPhone est dans ce dossier.

- **Données** : même compte, même base que app.thelfmethod.com. Ce qui est saisi d'un côté se voit de l'autre.
- **Mise à jour** : `npm run sync` refait `www/` depuis `app/`. Une nouvelle version App Store se fabrique quand on la demande ; entre deux, l'app garde l'écran de sa version (`window.LF_NATIF`), le web a toujours la dernière.
- **Périmé si** : `npm run www` s'arrête sur « Introuvable dans app/index.html » (la page a changé d'adresse de bibliothèque), ou si Apple relève la version de Xcode demandée.

## Fichiers
| Fichier | Rôle |
| --- | --- |
| `outils/prepare-www.mjs` | fabrique `www/` : même assemblage que le site, bibliothèques et formation embarquées |
| `natif/natif.js`, `natif/natif.css` | ce qui change dans l'app : Apple Santé, notifications (envoyées par `supabase/functions/notifs-push/apple.ts`), partage des fichiers, pas de paiement |
| `plugins/lf-sante/` | lecture d'Apple Santé (Swift), envoi à la fonction `sante-raccourci`, y compris app fermée |
| `outils/essai-navigateur.mjs` | essai de la page avec un faux pont et un faux compte |
| `outils/verif-nuits.swift` | essai du calcul du sommeil |
| `.github/workflows/ios-app.yml` | fabrique l'app et l'ouvre dans un simulateur, sans compte Apple |
| `.github/workflows/ios-testflight.yml` | version signée déposée sur TestFlight, lancée à la main depuis main (secrets listés en tête) |
| `fiche/`, `outils/fiche.mjs`, `.github/workflows/ios-fiche.yml` | fiche App Store (textes, captures, âge, pays, note au relecteur), posée dans App Store Connect à la main depuis main ; n'envoie rien à l'examen |
| `outils/archive.sh`, `outils/export.plist` | archive et signature |

## Règles Apple suivies
- 2.5.2 : pas de code téléchargé. Exception connue : le détourage des photos (MediaPipe) charge encore son module depuis jsDelivr.
- 3.1.1 et 3.1.3 : ni prix, ni paiement, ni lien vers un paiement.
- 5.1.3 : lecture seule, totaux du jour, aucune publicité.

## Commandes (Node 24)
`npm ci`, `npm run sync`, `npm run essai`. Sur un Mac : ouvrir `ios/App/App.xcodeproj`.
