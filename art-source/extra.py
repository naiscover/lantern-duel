import anim
from PIL import Image
guard=[dict(b=(-3,2),lean=-3,head=(0,1),hF=(-9,-4),hB=(2,-2),fF=(2,0),fB=(-4,0),tail=(3,-2),braid=(3,1),coat=(2,0),wing=(4,-6),flame=None)]
charge=[dict(b=(0,4),lean=1,head=(0,1),hF=(-12,5),hB=(5,2),fF=(4,0),fB=(-4,0),tail=(-1,-6),braid=(-2,-5),coat=(-3,-4),wing=(0,-8),flame=(0,0)),
        dict(b=(0,4),lean=1,head=(0,1),hF=(-12,4),hB=(5,1),fF=(4,0),fB=(-4,0),tail=(2,-9),braid=(1,-7),coat=(-1,-6),wing=(0,-12),flame=(1,-3))]
P=Image.new('RGBA',(384,192),'#1b1a33')
for r,(w,n) in enumerate((('fox','mizore'),('devil','vesper'))):
    for an,ps in(('guard',guard),('charge',charge)):
        s=Image.new('RGBA',(128*len(ps),96))
        for i,p in enumerate(ps): s.paste(anim.draw(w,p),(128*i,0))
        s.save(f'out/{n}_{an}.png'); P.alpha_composite(s,(0 if an=='guard' else 128,96*r))
P.resize((1152,576),0).save('anim/extra.png')
