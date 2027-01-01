#!/bin/sh
# Une seule fois, sur le Mac de Leni (où « gh » est connecté) : crée la clé d'envoi vers Google Play et la range dans les secrets GitHub.
# La clé reste dans ~/Cles-Google ; rien ne s'affiche. Perdue, Google permet d'en enregistrer une nouvelle (Play App Signing).
set -eu
DOSSIER="$HOME/Cles-Google"; P12="$DOSSIER/envoi.p12"; MDP="$DOSSIER/mot-de-passe.txt"
[ -e "$P12" ] && { echo "La clé existe déjà : $P12 (rien de changé)"; exit 1; }
umask 077; mkdir -p "$DOSSIER"
openssl rand -hex 24 > "$MDP"
openssl req -x509 -newkey rsa:2048 -sha256 -days 10000 -nodes -subj "/CN=LF Coaching" -keyout "$DOSSIER/cle.pem" -out "$DOSSIER/certificat.pem" 2>/dev/null
openssl pkcs12 -export -inkey "$DOSSIER/cle.pem" -in "$DOSSIER/certificat.pem" -name envoi -out "$P12" -passout "file:$MDP"
rm "$DOSSIER/cle.pem"
base64 < "$P12" | gh secret set ANDROID_CLE_B64 --repo Lenimen/Lf-guide
tr -d '\n' < "$MDP" | gh secret set ANDROID_CLE_MOT_DE_PASSE --repo Lenimen/Lf-guide
echo "Clé créée et rangée dans les secrets GitHub."
