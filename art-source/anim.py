import draw2 as D, os
from PIL import Image
OX,OY=22,14
src=open('draw4.py').read().split("if __name__=='__main__'")[0].replace("D.W,D.H,D.S=84,72,10","D.W,D.H,D.S=128,96,8")
f,d=src.split("def devil():")
def tag(s,marks):
    out=[]; todo=list(marks)
    for l in s.split('\n'):
        if todo and l.strip().startswith(todo[0][0]): out.append("    s.g('%s')"%todo.pop(0)[1])
        out.append(l)
    assert not todo,todo; return '\n'.join(out)
f=tag(f,[("m=T([(37,48,2)","tail"),("T([(37,36,1.9)","armB"),("T([(40,50,2.7)","legB"),("T([(47,50,2.7)","legF"),("m=P([(37,44)","body"),("P([(35,14)","head"),("for i,(x,y) in enum","braid"),('s.px([".rr."',"head"),("T([(48,35,1.9)","armF")])
d=tag(d,[("m=P([(38,37)","wing"),("T([(38,49,1.1)","dtail"),("P([(38,44)","coat"),("T([(40,49,2.8)","legB"),("T([(47,49,2.8)","legF"),("P([(38,45)","body"),("T([(38,35,1.9)","armB"),("P([(38,32)","body"),("m=P([(37,38)","coat"),("P([(41,43)","body"),("for q in([(36,18,7)","hair"),("P([(50,22)","head"),("T([(49,36,1.9)","armF"),("P([(69,31)","flame")])
c=lambda v:max(0,min(1,v))
Z=dict(b=(0,0),lean=0,head=(0,0),hF=(0,0),hB=(0,0),fF=(0,0),fB=(0,0),tail=(0,0),braid=(0,0),coat=(0,0),wing=(0,0),flame=(0,0),blink=False)
class Rig(D.Spr):
    pose=Z
    def __init__(s): super().__init__(); s.grp='body'
    def g(s,n): s.grp=n
    def m(s,x,y):
        p=s.pose; bx,by=p['b']; L=p['lean']; G=s.grp
        B=lambda y:(bx+L*c((44-y)/11),by)
        mix=lambda a,b,w:(a[0]+(b[0]-a[0])*w,a[1]+(b[1]-a[1])*w)
        add=lambda a,v,w:(a[0]+v[0]*w,a[1]+v[1]*w)
        H=(bx+L+p['head'][0],by+p['head'][1])
        if G=='body': q=B(y)
        elif G=='head': q=H
        elif G=='legF': q=mix((bx,by),p['fF'],c((y-47)/10))
        elif G=='legB': q=mix((bx,by),p['fB'],c((y-47)/10))
        elif G=='armF': q=mix(B(35),p['hF'],c((x-49)/11))
        elif G=='armB': q=mix(B(35),p['hB'],c((37-x)/9))
        elif G in('tail','dtail'): q=add((bx,by),p['tail'],c((((x-37)**2+(y-48)**2)**.5)/30)**1.4)
        elif G=='braid': q=add(H,p['braid'],c((34-x)/22))
        elif G=='hair': q=add(H,p['braid'],c((34-x)/18))
        elif G=='coat': q=add(B(y),p['coat'],c((y-42)/14))
        elif G=='wing': q=add(B(38),p['wing'],c((38-x)/32))
        elif G=='flame': q=add(p['hF'],p['flame'],c((30-y)/16))
        return x+q[0]+OX,y+q[1]+OY
    def poly(s,p,sm=True): return super().poly([s.m(*q) for q in p],sm)
    def tube(s,p): return super().tube([(*s.m(x,y),r) for x,y,r in p])
    def ln(s,p,col,clip=None): super().ln([s.m(*q) for q in p],col,clip)
    def P(s,p,col,k=2,extra=(),sm=True):
        if s.skip(): return Image.new('L',(D.W,D.H))
        return super().P(p,col,k,extra,sm)
    def skip(s): return s.grp=='flame' and s.pose['flame'] is None
    def px(s,rows,x,y,pal):
        if s.skip(): return
        if s.pose['blink'] and len(rows)==4 and rows[0]=='llll': rows=["....","....","llll"]
        x,y=s.m(x,y); super().px(rows,round(x),round(y),pal)
D.Spr=Rig; ns={}
exec(f+"def devil():"+d,ns); ns['D'].Spr=Rig
def draw(who,p): Rig.pose={**Z,**p}; return ns[who]()
idle=[dict(tail=(0,0),flame=(0,0)),
 dict(b=(0,1),head=(0,0),hF=(0,1),hB=(0,1),tail=(-1,-2),braid=(0,1),coat=(-1,0),wing=(0,-2),flame=(1,-1)),
 dict(b=(0,1),head=(0,0),hF=(0,1),hB=(0,1),tail=(-2,-4),braid=(-1,-1),coat=(-2,-1),wing=(0,-4),flame=(-1,-2)),
 dict(head=(0,0),tail=(-1,-2),braid=(-1,-2),coat=(-1,-1),wing=(0,-2),flame=(-1,0))]
blink={**idle[0],'blink':True}
strike=[ # wind-up, lunge, contact, follow-through, recovery
 dict(b=(-5,2),lean=-3,head=(0,1),hF=(-13,-3),hB=(1,-3),fF=(-2,0),fB=(-3,0),tail=(5,3),braid=(5,3),coat=(3,1),wing=(5,6),flame=(-3,-1)),
 dict(b=(5,3),lean=4,head=(0,0),hF=(9,-1),hB=(-3,-3),fF=(8,-2),fB=(-5,0),tail=(-3,-6),braid=(-7,-1),coat=(-7,-3),wing=(-3,-9),flame=(-7,3)),
 dict(b=(8,4),lean=5,head=(1,0),hF=(15,2),hB=(-3,-6),fF=(12,0),fB=(-6,0),tail=(-2,-10),braid=(-9,-5),coat=(-9,-6),wing=(-4,-13),flame=None),
 dict(b=(7,4),lean=4,head=(1,1),hF=(13,4),hB=(0,-2),fF=(12,0),fB=(-6,0),tail=(4,-7),braid=(-2,-7),coat=(-3,-6),wing=(0,-5),flame=None),
 dict(b=(3,2),lean=1,head=(0,0),hF=(4,2),hB=(1,1),fF=(5,0),fB=(-2,0),tail=(4,2),braid=(3,2),coat=(3,-1),wing=(2,3),flame=None)]
hurt=dict(b=(-5,1),lean=-5,head=(-1,1),hF=(-5,-4),hB=(-1,-5),fF=(-2,0),fB=(-3,0),tail=(5,-3),braid=(6,-2),coat=(4,-2),wing=(5,-6),flame=None,blink=True)
if __name__=='__main__':
    os.makedirs('anim',exist_ok=True)
    for who,name in(('fox','mizore'),('devil','vesper')):
        for an,ps in(('idle',idle+[blink]),('strike',strike),('hurt',[hurt])):
            fr=[draw(who,p) for p in ps]; sh=Image.new('RGBA',(128*len(fr),96))
            for i,x in enumerate(fr): sh.paste(x,(128*i,0)); x.save(f'anim/{name}_{an}_{i}.png')
            sh.save(f'anim/{name}_{an}.png')
    p=Image.new('RGBA',(640,384),'#e9e0d2')
    for r,n in enumerate(['mizore_idle','mizore_strike','vesper_idle','vesper_strike']): p.alpha_composite(Image.open(f'anim/{n}.png'),(0,96*r))
    p.resize((1920,1152),0).save('anim/contact.png')
