import sys,glob
from PIL import Image
d=sys.argv[1];fs=sorted(glob.glob(d+'/*.png'));ims=[Image.open(f) for f in fs];w=ims[0].width
s=Image.new('RGB',(w*len(ims),w));[s.paste(im,(w*i,0)) for i,im in enumerate(ims)];s.save(d+'/sheet.jpg',quality=85)
