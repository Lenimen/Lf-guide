# Images de la fiche Play Store, à partir de celles de l'iPhone : l'îlot d'Apple devient une caméra en poinçon (Google refuse l'appareil d'une autre marque).
# Usage, depuis la racine du dépôt : python3 -I android-app/outils/fiche-images.py
from PIL import Image, ImageDraw
for n in ['1-semaine', '2-seance', '3-nutrition', '4-progression', '5-messages', '6-competitions']:
    im = Image.open(f'ios-app/fiche/{n}.jpg').convert('RGB')
    d = ImageDraw.Draw(im)
    for y in range(554, 650):  # couleur de l'écran relue ligne par ligne, à gauche de l'îlot
        d.line([(505, y), (815, y)], fill=im.getpixel((495, y)))
    d.ellipse([638, 579, 682, 623], fill=(0, 0, 0))
    im.save(f'android-app/fiche/{n}.jpg', quality=92)
Image.open('ios-app/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png').convert('RGBA').resize((512, 512), Image.LANCZOS).save('android-app/fiche/icone-512.png')
