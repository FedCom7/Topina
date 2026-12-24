"""Dai render (r/g{anno}_NNN.png) e dalla sagoma (r/s{anno}.bin) al file del sito,
images/anelli/{anno}.bin, piu' la miniatura. uso: python confeziona.py CARTELLA_USCITA ANNO..."""
import sys,json,struct,io,os
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageFilter
Q=os.path.dirname(os.path.abspath(__file__));OUT=sys.argv[1];NF=60
D,EL,MIRA,F=13.7,np.radians(17),-.17,100/18      # la camera di anello.py
os.makedirs(OUT,exist_ok=True)
def camera(k):    # quella degli anelli, o quella scritta accanto alla sagoma (i trofei)
    global D,EL,MIRA,LZ,z,y
    f=f'{Q}/r/s{k}.json';c=json.load(open(f)) if os.path.exists(f) else {'d':13.7,'el':17,'mira':-.17}
    D,EL,MIRA=c['d'],np.radians(c['el']),c['mira'];o=np.array([0,D*np.sin(EL)-MIRA,D*np.cos(EL)]);LZ=np.linalg.norm(o);z=o/LZ;y=np.array([0,z[2],-z[1]]);return c
o=np.array([0,D*np.sin(EL)-MIRA,D*np.cos(EL)]);LZ=np.linalg.norm(o);z=o/LZ;y=np.array([0,z[2],-z[1]]);x=np.array([1.,0,0])
def ruota(P,g):c,s=np.cos(g),np.sin(g);return np.stack([P[:,0]*c+P[:,2]*s,P[:,1],P[:,2]*c-P[:,0]*s],1)
for anno in sys.argv[2:]:
    cam=camera(anno)
    b=open(f'{Q}/r/s{anno}.bin','rb').read();nv,ni=struct.unpack('<II',b[:8]);P=np.frombuffer(b[8:8+nv*6],'<i2').reshape(-1,3)/10000;T=np.frombuffer(b[8+nv*6:],'<u2').reshape(-1,3)
    def uno(i):
        im=Image.open(f'{Q}/r/g{anno}_{i:03d}.png').convert('RGBA');w=im.width
        s=io.BytesIO();im.save(s,'WEBP',quality=70,alpha_quality=75,method=5)
        # i lampi: puntini bruciati, molto piu' chiari di quello che hanno intorno
        l=im.convert('RGB').convert('L');a=np.asarray(l,float);m=np.asarray(l.filter(ImageFilter.GaussianBlur(9)),float)
        c=np.where((a>251)&(a-m>95),a-m,0);out=[]
        Pv=ruota(P,-2*np.pi*i/NF);Pv[:,1]-=MIRA;d=LZ-Pv@z;S=np.stack([(Pv@x)*F/d,(Pv@y)*F/d],1)
        A,B,C=S[T[:,0]],S[T[:,1]],S[T[:,2]]
        while len(out)<5 and c.max()>0:
            yy,xx=np.unravel_index(c.argmax(),c.shape);k=c[yy,xx]
            c[max(0,yy-70):yy+70,max(0,xx-70):xx+70]=0
            p=np.array([(xx+.5)/w*2-1,1-(yy+.5)/w*2])
            v0,v1,v2=B-A,C-A,p-A;den=v0[:,0]*v1[:,1]-v1[:,0]*v0[:,1];den=np.where(abs(den)<1e-9,1e-9,den)
            s1=(v2[:,0]*v1[:,1]-v1[:,0]*v2[:,1])/den;s2=(v0[:,0]*v2[:,1]-v2[:,0]*v0[:,1])/den
            q=np.where((s1>=0)&(s2>=0)&(s1+s2<=1))[0]
            if not len(q):continue
            t=T[q];r=(1-s1[q]-s2[q])[:,None]*P[t[:,0]]+s1[q][:,None]*P[t[:,1]]+s2[q][:,None]*P[t[:,2]]
            z_=(1-s1[q]-s2[q])*d[t[:,0]]+s1[q]*d[t[:,1]]+s2[q]*d[t[:,2]]
            out.append([int(round(n*1000)) for n in r[z_.argmin()]]+[round(min(1,.35+(k-95)/110),2)])
        return s.getvalue(),out
    with ThreadPoolExecutor(6) as e:R=list(e.map(uno,range(NF)))
    ordine=[0]+[k for j in range(1,NF//2) for k in(j,NF-j)]+[NF//2]
    testa=json.dumps({'cam':cam,'nf':NF,'nv':nv,'ni':ni,'ordine':ordine,'misure':[len(R[i][0]) for i in ordine],'lampi':[r[1] for r in R]},separators=(',',':')).encode()
    testa+=b' '*(-len(testa)%4)
    open(f'{OUT}/{anno}.bin','wb').write(struct.pack('<I',len(testa))+testa+b[8:]+b''.join(R[i][0] for i in ordine))
    tr=anno[0]=='t';m=Image.open(f'{Q}/r/g{anno}_{2 if tr else 3:03d}.png').convert('RGBA');m.resize((560,560) if tr else (300,300),Image.LANCZOS).save(f'{OUT}/{anno}-mini.webp',quality=82,method=6)
    print(anno,round(os.path.getsize(f'{OUT}/{anno}.bin')/1e6,2),'MB, lampi',sum(len(r[1]) for r in R))
