# corps.glb : sources, licences et crédits

`corps.glb` est le corps en 3D de l'atlas des muscles de la formation (bloc `atlas`, sections LFI de `academy.html`).
Un objet par muscle ou par chef, la peau en transparence.

## Sources
- **BodyParts3D**, © The Database Center for Life Science, licence CC BY-SA 2.1 Japon
  (https://creativecommons.org/licenses/by-sa/2.1/jp/). Données : https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/
  Tous les muscles et la peau, sauf les deux ci-dessous.
- **Z-Anatomy**, « The libre 3D atlas of anatomy », licence CC BY-SA 4.0
  (https://creativecommons.org/licenses/by-sa/4.0/). Projet : https://github.com/Z-Anatomy
  Le grand dorsal et le grand droit, absents de BodyParts3D.

## Ce qui a été modifié
Maillages simplifiés, regroupés par muscle ou par chef, renommés, mis à l'échelle en mètres ; grand dorsal et grand droit
recalés sur le corps de BodyParts3D ; grand dorsal coupé en haut et bas par un plan horizontal (coupe approximative).
Fabrication : `outils/app-lf/avatar/build_glb.py` du dossier de travail du projet (25/12/2026).

## Licence de ce fichier
Ce fichier dérivé est partagé sous CC BY-SA 4.0, comme ces deux licences le demandent pour une œuvre dérivée
(partage dans les mêmes conditions ; une œuvre dérivée d'un contenu CC BY-SA 2.x peut passer sous une version ultérieure
de la même licence, voir https://creativecommons.org/share-your-work/licensing-considerations/compatible-licenses).
Lecture des pages officielles faite le 26/12/2026, pas un avis de juriste.

## Crédits à afficher partout où le modèle est montré
« Modèle 3D : BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japon, modifié.
Grand dorsal et grand droit : Z-Anatomy, CC BY-SA 4.0. »
