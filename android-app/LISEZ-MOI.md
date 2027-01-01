# App Android LF Coaching

La page de `app/` embarquée dans une app Android (Capacitor 9), avec la lecture de Santé Connect. Même principe que `ios-app/`, copié et non partagé. La version web n'est pas touchée.

- **Mise à jour** : `npm run sync` refait `www/` depuis `app/`. Périmé si `npm run www` s'arrête sur « Introuvable dans app/index.html », ou si Google relève le niveau d'API exigé (36 depuis le 31/08/2026 ; l'app vise 37).
- **Pas dans cette version** : les notifications (il faudra un projet Firebase, une colonne et un envoi à part, sans toucher à `push_ios`) ; la variabilité cardiaque (Android mesure le RMSSD, Apple le SDNN : chiffres non comparables).
- **Avant toute donnée réelle** : la page de confidentialité et l'accord santé ne parlent que d'Apple Santé (fil RGPD).

## Fichiers
| Fichier | Rôle |
| --- | --- |
| `outils/prepare-www.mjs` | fabrique `www/`, bibliothèques et formation embarquées |
| `natif/natif.js`, `natif/natif.css` | Santé Connect (écran d'accord avant connexion, `consentements` objet `sante_connect`), partage de fichiers, bouton retour, pas de paiement |
| `plugins/lf-sante/` | lecture de Santé Connect (Kotlin), envoi à la fonction `sante-raccourci`, à peu près toutes les heures |
| `android/` | projet Android |
| `outils/essai-navigateur.mjs` | essai de la page avec un faux pont et un faux compte |
| `outils/essai-telephone.sh` | ouverture sur un téléphone simulé |
| `.github/workflows/android-app.yml` | les deux essais, l'app d'essai (APK) et le paquet Play Store non signé ; aucun compte Google |

## Commandes (Node 24, Java 21, SDK Android 37)
`npm ci`, `npm run sync`, `npm run essai`, puis `cd android && ./gradlew :app:assembleDebug`.

## Envoi vers Google Play (rien ne part sans le oui de Leni)
- `fiche/` : textes (fiche.json, à recopier dans la Play Console) et images. Images refaites avec `outils/fiche-images.py` et `outils/fiche-banniere.cjs`.
- Une seule fois : `outils/creer-cle.sh` sur le Mac (clé dans `~/Cles-Google` et dans les secrets GitHub).
- À chaque version : workflow « Paquet Android pour Google Play » sur main, avec un numéro plus grand, puis déposer le fichier dans Play Console > Test interne. Le premier envoi fige le nom du paquet, `com.thelfmethod.coaching`.
