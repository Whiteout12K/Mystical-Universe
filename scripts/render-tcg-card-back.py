"""Rasterize the existing CSS-style torch card back into one shared PNG.
Run from the repository root; requires Pillow. No per-card images are generated.
"""
from pathlib import Path
from math import hypot
from PIL import Image, ImageDraw, ImageOps
root=Path(__file__).resolve().parents[1]
w,h=430,602
image=Image.new('RGB',(w,h));pixels=image.load()
stops=[(0,(39,50,68)),(.55,(16,23,34)),(1,(48,52,67))]
for y in range(h):
 for x in range(w):
  t=(x/w+y/h)/2
  a,b=(stops[0],stops[1]) if t<.55 else (stops[1],stops[2]);f=(t-a[0])/(b[0]-a[0]);c=[a[1][i]+f*(b[1][i]-a[1][i]) for i in range(3)]
  glow=max(0,1-hypot((x-w/2)/(w*.66),(y-h/2)/(h*.66)))*.24
  stripe=.035 if (x+y)%16<1 else 0
  pixels[x,y]=tuple(round(v*(1-glow-stripe)+(113,96,68)[i]*glow+198*stripe) for i,v in enumerate(c))
image=image.convert('RGBA');draw=ImageDraw.Draw(image)
for inset,color,width in [(1,'#d4b878',2),(5,'#0b111c',3),(9,'#756440',1),(16,'#b09b6650',1)]:
 draw.rounded_rectangle((inset,inset,w-1-inset,h-1-inset),radius=16-inset//2,outline=color,width=width)
torch=Image.open(root/'images/website/torch_round_trans.png').convert('RGBA');torch.thumbnail((258,325),Image.Resampling.LANCZOS)
seal=Image.new('RGBA',torch.size,'#e3ca8b');seal.putalpha(torch.getchannel('A'));image.alpha_composite(seal,((w-torch.width)//2,(h-torch.height)//2))
mask=Image.new('L',(w,h));ImageDraw.Draw(mask).rounded_rectangle((0,0,w-1,h-1),radius=16,fill=255);image.putalpha(mask)
output=root/'images/ai_ML/tcg-card-back.png';output.parent.mkdir(parents=True,exist_ok=True);image.save(output,optimize=True)
print(output,output.stat().st_size,'bytes')
