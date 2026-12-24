# I trofei Lombardi. uso: python trofeo.py ANNO MODO [px] [campioni] [fotogrammi]
# MODO: foto (G=angoli) | giro | sagoma. Le incisioni sono un'immagine per faccia (PIL).
import bpy,bmesh,math,os,sys,struct,json,random,time
import numpy as np
from math import pi,sin,cos,hypot
from mathutils import Matrix,Vector
from PIL import Image,ImageDraw,ImageFont,ImageFilter
Q=os.path.dirname(os.path.abspath(__file__));SITO=os.path.join(Q,'..','..')
for c in('r','inc'):os.makedirs(f'{Q}/{c}',exist_ok=True)
ANNO=int(sys.argv[1]);MODO=sys.argv[2];KID=f't{ANNO}'
PX=int(sys.argv[3]) if len(sys.argv)>3 else 600;SPP=int(sys.argv[4]) if len(sys.argv)>4 else 64;NF=int(sys.argv[5]) if len(sys.argv)>5 else 60
CAPI,LASERS,SOMMO,OSCURUS=(('capi','CAPI DEI PIANETI'),('lasers','LASERS'),('sommo','SOMMO'),('oscurus','OSCURUS'))
R_={2019:('I',LASERS,'127.64',CAPI,'102.96'),2020:('II',SOMMO,'202.62',LASERS,'161.30'),2021:('III',CAPI,'144.42',OSCURUS,'127.38'),
2022:('IV',SOMMO,'129.50',OSCURUS,'127.78'),2023:('V',LASERS,'121.08',OSCURUS,'115.36'),2024:('VI',LASERS,'150.88',SOMMO,'99.28'),2025:('VII',CAPI,'148.74',LASERS,'136.90')}.get(ANNO)
H=4.42;Y0=-H/2          # altezza tutta, piede
CAM=dict(d=13.7,el=6,mira=0.)
HB=.672*H;R0,R1=.196*H,.092*H   # base: altezza, raggio agli spigoli sotto e sopra
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;coll=sc.collection
root=bpy.data.objects.new('root',None);coll.objects.link(root)

# ---------- la sezione: triangolo a lati concavi, spigoli appena smussati
def sezione(n):
    """punti (x,z) a raggio 1 agli spigoli, faccia 0 verso +Z; con la coordinata u 0..1 sulla faccia"""
    o=[]
    for f in range(3):
        a0=f*2*pi/3-pi/3;a1=a0+2*pi/3;A=(sin(a0),cos(a0));B=(sin(a1),cos(a1));m=(sin((a0+a1)/2),cos((a0+a1)/2))
        for i in range(n+1):
            t=.022+(1-.044)*i/n;c=.25*(1-(2*t-1)**2)-.012
            o.append((A[0]+(B[0]-A[0])*t-m[0]*c,A[1]+(B[1]-A[1])*t-m[1]*c,f,t))
    return o
def raggio(k):return R1+(R0-R1)*((1-k)**1.03)
def tocca(x,z):     # a che altezza una colonna della base incontra la palla
    y=Y0+.60*H
    while y<Y0+.735*H:
        d=Vector((x,y,z))-CP;t=d.dot(AX)/LP
        if abs(t)<1 and (d-AX*(t*LP)).length<prof(t)-.012:break
        y+=.004
    return y
def base(nu,nv):
    S=sezione(nu);n=len(S);V=[];F=[];UV=[];MI=[]
    CIMA=[tocca(x*R1,z*R1) for x,z,_,_ in S]
    ks=[0,.004]+[.004+.996*j/nv for j in range(1,nv+1)]
    for j,k in enumerate(ks):
        r=raggio(k)*(.985 if j==0 else 1)
        for i,(x,z,f,t) in enumerate(S):
            q=max(0,(k-.86)/.14);V.append((x*r,Y0+k*HB+q*q*(CIMA[i]-Y0-HB),z*r))
    for j in range(len(ks)-1):
        for i in range(n):
            i2=(i+1)%n;F.append((j*n+i,j*n+i2,(j+1)*n+i2,(j+1)*n+i));fa=S[i][2];ok=S[i2][2]==fa;MI.append(fa if ok else 3)
            UV+=[(S[i][3],ks[j]),(S[i2][3] if ok else 1,ks[j]),(S[i2][3] if ok else 1,ks[j+1]),(S[i][3],ks[j+1])]
    F.append(tuple(range(n))[::-1]);MI.append(3);UV+=[(0,0)]*n
    return V,F,UV,MI
# ---------- la palla: 11 pollici su 22, in posizione da calcio
LP=.250*H;RP=.156*H      # mezza lunghezza, raggio
# la palla sta nel piano della faccia davanti: la punta verso chi guarda, bassa; l'altra dietro, alta
IN=math.radians(31)
AX=Vector((0,sin(IN),-cos(IN)));CP=Vector((0,Y0+H-hypot(LP*sin(IN),RP*cos(IN)),.0))
N0=Vector((0,cos(IN),sin(IN)));N1=AX.cross(N0)      # N0: i lacci, in cima
def prof(t):   # t -1..1 lungo l'asse
    return RP*max(0,(1-abs(t)**1.92))**.74
def suP(t,a,h=0):
    r=prof(t)+h;return CP+AX*(t*LP)+(N0*cos(a)+N1*sin(a))*r
def palla(nt,na,solchi=True):
    V=[tuple(CP-AX*LP)];F=[]
    ts=[-cos(pi*j/nt) for j in range(1,nt)]
    for t in ts:
        for i in range(na):
            a=2*pi*i/na;h=0
            if solchi:
                d=min(abs((a-k*pi/2+pi)%(2*pi)-pi) for k in range(4))*prof(t)
                h=-.012*math.exp(-(d/.0065)**2)-.006*math.exp(-(d/.05)**2)   # la cucitura e i bordi dei pannelli che si gonfiano
                h*=min(1,(1-abs(t))*14)
            V.append(tuple(suP(t,a,h)))
    V.append(tuple(CP+AX*LP));n=len(V)-1
    for i in range(na):F.append((0,1+(i+1)%na,1+i));F.append((n,n-na+i,n-na+(i+1)%na))
    for j in range(nt-2):
        for i in range(na):i2=(i+1)%na;F.append((1+j*na+i,1+j*na+i2,1+(j+1)*na+i2,1+(j+1)*na+i))
    return V,F
def mesh(n,V,F,ang=30,UV=None,MI=None):
    me=bpy.data.meshes.new(n);me.from_pydata(V,[],F);me.update()
    if UV:
        l=me.uv_layers.new(name='u');l.data.foreach_set('uv',[c for u in UV for c in u])
    if MI:
        for q in range(max(MI)+1):me.materials.append(None)
        me.polygons.foreach_set('material_index',MI)
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons));me.set_sharp_from_angle(angle=math.radians(ang));return me
def oggetto(me,mats):
    o=bpy.data.objects.new(me.name,me);coll.objects.link(o)
    ix=[p.material_index for p in me.polygons];me.materials.clear()
    for m in mats:me.materials.append(m)
    me.polygons.foreach_set('material_index',ix);o.parent=root;return o

if MODO=='sagoma':
    vv=[];ff=[]
    for V,F in(base(8,10)[:2],palla(26,40,False)):
        me=mesh('s',V,F);me.calc_loop_triangles();b=len(vv);vv+=[(v.co+v.normal*.008)[:] for v in me.vertices];ff+=[b+i for t in me.loop_triangles for i in t.vertices]
    open(f'{Q}/r/s{KID}.bin','wb').write(struct.pack('<II',len(vv),len(ff))+np.array([c*10000 for v in vv for c in v],'<i2').tobytes()+np.array(ff,'<u2').tobytes())
    json.dump(CAM,open(f'{Q}/r/s{KID}.json','w'));print('sagoma',len(vv),len(ff)//3);sys.exit()

# ---------- le incisioni
WI,HI=1100,2400
def FN(n,s):return ImageFont.truetype(f'{Q}/font/{n}.ttf',s)
def larga(y):return raggio(1-y/HI)/R0         # larghezza della faccia a quell'altezza (1 = il fondo)
def testo(im,t,y,alt,largo,font='Cinzel700',tr=.06):
    """scritta centrata alta `alt`, non piu' larga di `largo` della faccia; le UV si stringono in alto, si compensa"""
    f=FN(font,400);d=ImageDraw.Draw(im);x=0;L=[]
    for c in t:L.append((c,x));x+=f.getlength(c)+400*tr
    x-=400*tr;b=f.getbbox(t);T=Image.new('L',(int(x)+40,b[3]-b[1]+40));dd=ImageDraw.Draw(T)
    for c,px in L:dd.text((20+px,20-b[1]),c,font=f,fill=255)
    kx=(HB/HI)/(1.70*R0*larga(y)/WI)           # pixel non quadrati: rapporto fra altezza e larghezza vere
    w,h=T.width*alt/T.height*kx,alt
    if w>largo*WI:h*=largo*WI/w;w=largo*WI
    T=T.resize((max(1,int(w)),max(1,int(h))),Image.LANCZOS);im.paste(255,(int(WI/2-w/2),int(y-h/2)),T)
def scudo(im,y,alt):      # lo scudo: i pieni diventano incisione, il bianco resta lucido
    m=Image.open(f'{SITO}/Logos/nfl-shield.png').convert('RGBA');m=m.crop(m.getbbox());p=np.asarray(m,float)/255
    v=np.clip((1-p[...,:3].min(2))*1.25,0,1)*p[...,3];blu=p[...,2]>p[...,0]+.12;v=np.clip(1-v,0,1)*p[...,3];v=np.where(blu,.30*p[...,3],v)
    kx=(HB/HI)/(1.70*R0*larga(y)/WI);m=Image.fromarray((v*255).astype('uint8')).resize((int(m.width*alt/m.height*kx),alt),Image.LANCZOS)
    F=Image.new('L',im.size);F.paste(m,(int(WI/2-m.width/2),int(y-alt/2)));B=F.filter(ImageFilter.MaxFilter(9)).point(lambda q:255 if q>20 else 0);C=F.point(lambda q:255 if q>20 else 0)
    im.paste(Image.fromarray(np.maximum(np.maximum(np.asarray(im),np.asarray(F)),np.where(np.asarray(C.filter(ImageFilter.MinFilter(9)))>0,0,np.asarray(B)))))
def marchio(im,k,y,alt):
    m=Image.open(f'{SITO}/images/filigrana/{k}.webp').convert('RGBA').split()[3];m=m.crop(m.getbbox())
    kx=(HB/HI)/(1.70*R0*larga(y)/WI);w=m.width*alt/m.height*kx;h=alt
    if w>.86*WI:h*=.86*WI/w;w=.86*WI
    m=m.resize((int(w),int(h)),Image.LANCZOS);im.paste(255,(int(WI/2-w/2),int(y-h/2)),m)
facce=[Image.new('L',(WI,HI)) for _ in range(3)]
if R_:
    rom,(k1,n1),p1,(k2,n2),p2=R_
    a,b,c=facce;SA='Jost500'
    testo(a,'VINCE LOMBARDI',628,48,.80,SA,.10);testo(a,'TROPHY',712,48,.6,SA,.10)
    scudo(a,955,400)
    testo(a,'SUPER BOWL '+rom,1262,58,.80,SA,.10);testo(a,str(ANNO),1352,54,.6,SA,.14)
    testo(a,f'{n1}  {p1}',1500,48,.84,SA,.07);testo(a,f'{n2}  {p2}',1580,48,.84,SA,.07)
    marchio(b,k1,1010,560);testo(b,n1,1440,84,.80,SA,.10);testo(b,'CHAMPIONS',1560,56,.7,SA,.14)
    testo(c,'SUPER BOWL',1010,64,.80,SA,.10);testo(c,rom,1260,300,.72,'Cinzel700',.04);testo(c,str(ANNO),1520,84,.6,SA,.16)
for i,f in enumerate(facce):Image.merge('RGB',(f.filter(ImageFilter.GaussianBlur(.8)),f.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(3)),f)).save(f'{Q}/inc/{KID}_{i}.png')

def argento(n,inc=None):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;b=t.nodes['Principled BSDF']
    C0=(.93,.925,.91,1) if R_ else (.16,.16,.17,1);RU=.012 if R_ else .20
    b.inputs['Metallic'].default_value=1;b.inputs['Base Color'].default_value=C0;b.inputs['Roughness'].default_value=RU
    # argento lucidato a mano: la superficie non e' mai uno specchio perfetto
    nz=t.nodes.new('ShaderNodeTexNoise');nz.inputs['Scale'].default_value=2.2;co=t.nodes.new('ShaderNodeTexCoord');bu=t.nodes.new('ShaderNodeBump')
    bu.inputs['Strength'].default_value=.016;bu.inputs['Distance'].default_value=.10;t.links.new(co.outputs['Object'],nz.inputs['Vector']);t.links.new(nz.outputs[0],bu.inputs['Height']);t.links.new(bu.outputs[0],b.inputs['Normal'])
    n2=t.nodes.new('ShaderNodeTexNoise');n2.inputs['Scale'].default_value=3.1;n2.inputs['Detail'].default_value=7;n2.inputs['Roughness'].default_value=.66;t.links.new(co.outputs['Object'],n2.inputs['Vector'])
    mo=t.nodes.new('ShaderNodeMapRange');mo.inputs[1].default_value=.42;mo.inputs[2].default_value=.72;mo.inputs[3].default_value=RU;mo.inputs[4].default_value=RU+(.035 if inc else .012);t.links.new(n2.outputs[0],mo.inputs[0]);t.links.new(mo.outputs[0],b.inputs['Roughness'])
    if inc and R_:
        im=t.nodes.new('ShaderNodeTexImage');im.image=bpy.data.images.load(inc);im.image.colorspace_settings.name='Non-Color';im.interpolation='Cubic';im.extension='EXTEND'
        mc=t.nodes.new('ShaderNodeMix');mc.data_type='RGBA';mc.inputs[6].default_value=C0;mc.inputs[7].default_value=(.97,.97,.96,1);t.links.new(im.outputs[0],mc.inputs[0]);t.links.new(mc.outputs[2],b.inputs['Base Color'])
        mr=t.nodes.new('ShaderNodeMapRange');t.links.new(mo.outputs[0],mr.inputs[3]);mr.inputs[4].default_value=.62;t.links.new(im.outputs[0],mr.inputs[0]);t.links.new(mr.outputs[0],b.inputs['Roughness'])
        b2=t.nodes.new('ShaderNodeBump');b2.invert=True;b2.inputs['Strength'].default_value=.16;b2.inputs['Distance'].default_value=.012;em=t.nodes.new('ShaderNodeMath');em.operation='MULTIPLY';em.inputs[1].default_value=.34;t.links.new(im.outputs[0],em.inputs[0]);t.links.new(em.outputs[0],b.inputs['Emission Strength']);b.inputs['Emission Color'].default_value=(1,.99,.96,1)
        me_=t.nodes.new('ShaderNodeMapRange');me_.inputs[3].default_value=1;me_.inputs[4].default_value=.35;t.links.new(im.outputs[0],me_.inputs[0]);t.links.new(me_.outputs[0],b.inputs['Metallic']);t.links.new(im.outputs[0],b2.inputs['Height']);t.links.new(bu.outputs[0],b2.inputs['Normal']);t.links.new(b2.outputs[0],b.inputs['Normal'])
    return m
# Le facce della base: specchio vero, riflettono la palla e la sala. La folla fa granito, quindi il mondo non ce l'ha:
# se la porta addosso solo la palla (FOLLA, aggiunta sul suo riflesso).
def riflesso(t,img):
    N=t.nodes.new;tc=N('ShaderNodeTexCoord');mp=N('ShaderNodeMapping');mp.inputs['Rotation'].default_value=(pi/2,0,0);t.links.new(tc.outputs['Reflection'],mp.inputs[0])
    en=N('ShaderNodeTexEnvironment');en.image=img;t.links.new(mp.outputs[0],en.inputs[0]);return en.outputs[0]
def faccia(n,inc):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;t.nodes.clear();N=t.nodes.new;K=t.links.new
    o=N('ShaderNodeOutputMaterial');tc=N('ShaderNodeTexCoord');uv=N('ShaderNodeUVMap');uv.uv_map='u'
    nz=N('ShaderNodeTexNoise');nz.inputs['Scale'].default_value=1.0;nz.inputs['Detail'].default_value=1;K(tc.outputs['Object'],nz.inputs['Vector'])
    bu=N('ShaderNodeBump');bu.inputs['Strength'].default_value=.10;bu.inputs['Distance'].default_value=.10;K(nz.outputs[0],bu.inputs['Height'])
    gl=N('ShaderNodeBsdfAnisotropic');gl.inputs['Color'].default_value=(.95,.945,.93,1);gl.inputs['Roughness'].default_value=.006;K(bu.outputs[0],gl.inputs['Normal'])
    im=N('ShaderNodeTexImage');im.image=bpy.data.images.load(inc);im.image.colorspace_settings.name='Non-Color';im.interpolation='Cubic';im.extension='EXTEND';K(uv.outputs[0],im.inputs[0])
    sp=N('ShaderNodeSeparateColor');K(im.outputs[0],sp.inputs[0])
    nero=N('ShaderNodeEmission');nero.inputs[0].default_value=(.012,.013,.015,1);sat=N('ShaderNodeEmission');sat.inputs[0].default_value=(.72,.725,.72,1)
    f=N('ShaderNodeMath');f.operation='MULTIPLY';f.inputs[1].default_value=1.;K(sp.outputs[1],f.inputs[0])
    a=N('ShaderNodeMixShader');K(f.outputs[0],a.inputs[0]);K(gl.outputs[0],a.inputs[1]);K(nero.outputs[0],a.inputs[2])
    b=N('ShaderNodeMixShader');K(sp.outputs[0],b.inputs[0]);K(a.outputs[0],b.inputs[1]);K(sat.outputs[0],b.inputs[2]);K(b.outputs[0],o.inputs[0]);return m
AR=argento('argento');V,F,UV,MI=base(40,120)
SP=argento('spigolo')      # gli spigoli prendono un filo di luce: sul nero la base si perdeva
if R_:q_=SP.node_tree.nodes['Principled BSDF'];q_.inputs['Emission Color'].default_value=(.62,.76,1,1);q_.inputs['Emission Strength'].default_value=.45
oggetto(mesh('base',V,F,34,UV,MI),[(faccia if R_ else argento)(f'f{i}',f'{Q}/inc/{KID}_{i}.png') for i in range(3)]+[SP])
oggetto(mesh('palla',*palla(300,1080),80),[AR])
# ---------- i lacci: una riga lunga e otto traverse, tondi e in rilievo
def tubo(pt,r,nrm):
    n=len(pt);V=[];F=[];K=10
    for i,p in enumerate(pt):
        d=(pt[min(n-1,i+1)]-pt[max(0,i-1)]).normalized();u=nrm[i];w=d.cross(u).normalized();q=min(1,min(i,n-1-i)/2.2+.05)**.5
        for k in range(K):
            f=2*pi*k/K;V.append(tuple(p+(w*cos(f)*1.45+u*sin(f)*.80)*r*q))
    for i in range(n-1):
        for k in range(K):F.append((i*K+k,i*K+(k+1)%K,(i+1)*K+(k+1)%K,(i+1)*K+k))
    F+=[tuple(range(K)),tuple(range((n-1)*K,n*K))[::-1]];oggetto(mesh('laccio',V,F,70),[AR])
def nor(t,a):e=1e-3;return (suP(t+e,a)-suP(t-e,a)).cross(suP(t,a+e)-suP(t,a-e)).normalized()*(-1)
def nn(t,a):
    v=nor(t,a);return v if v.dot(suP(t,a)-CP)>0 else -v
T0,T1=-.44,.34
for lato in(-1,1):tubo([suP(T0-.02+(T1-T0+.04)*i/60,lato*.022/(prof(T0-.02+(T1-T0+.04)*i/60)/RP),.006) for i in range(61)],.0085,[nn(T0-.02+(T1-T0+.04)*i/60,0) for i in range(61)])
for j in range(8):
    t=T0+(T1-T0)*j/7;aa=.185/(prof(t)/RP)
    for d_ in(-.010,.010):tubo([suP(t+d_,-aa+2*aa*i/18,.013) for i in range(19)],.0105,[nn(t+d_,-aa+2*aa*i/18) for i in range(19)])

# ---------- studio: buio, con pannelli grandi che si leggono nel metallo
def guarda(da,a):
    z=(Vector(da)-Vector(a)).normalized();x=Vector((0,1,0)).cross(z).normalized();y=z.cross(x);m=Matrix((x,y,z)).transposed().to_4x4();m.translation=da;return m
def luce(da,lx,ly,e,c=(1,1,1),a=(0,0,0)):
    l=bpy.data.lights.new('l','AREA');l.shape='RECTANGLE';l.size=lx;l.size_y=ly;l.energy=e;l.color=c;o=bpy.data.objects.new('l',l);coll.objects.link(o);o.matrix_world=guarda(da,a);o.visible_camera=False
# un'immagine tutt'attorno, sfumata: riflettori alti, folla sfocata, campo scuro, e il led della nicchia nel colore di chi ha vinto
EW,EH=4096,2048
def ambiente():
    rn=np.random.default_rng(7);U,W_=np.meshgrid((np.arange(EW)+.5)/EW,(np.arange(EH)+.5)/EH)
    az=((.75-U)*360+180)%360-180;el_=W_*180-90          # az 0 = verso chi guarda, + = destra; la riga 0 e' in basso
    def liscio(x,a,b):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
    # sopra un cielo buio che sale liscio, sotto il campo scuro, in mezzo un orizzonte netto
    E=np.interp(el_,[-90,-40,-6,-1.6,-.4,.6,14,35,60,90],[.008,.012,.022,.040,.070,.016,.018,.040,.09,.15])[...,None]*np.array([.96,1,1.07])
    a1,e1=az[0],el_[:,0]
    def box(a0,e0,wa,he,so,rad,c=(1,1,1),se=None):       # colonne per righe: si tocca solo il pezzo che serve
        d=np.abs((a1-a0+180)%360-180);mx=1-liscio(d,wa/2-so,wa/2+so);my=1-liscio(np.abs(e1-e0),he/2-(se or so),he/2+(se or so))
        X_,Y_=np.nonzero(mx)[0],np.nonzero(my)[0]
        if len(X_) and len(Y_):E[np.ix_(Y_,X_)]+=(my[Y_][:,None]*mx[X_][None,:])[...,None]*rad*np.array(c)
    # la folla: tante macchie di misure diverse, piu' fitta vicino all'orizzonte, coi colori di chi ha vinto
    TC={'capi':(1,.26,.02),'lasers':(1,.62,.08),'sommo':(.05,.60,.58),'oscurus':(.85,.03,.12)}.get(R_[1][0]) if R_ else (.4,.4,.45)
    pal=np.array([(1,.86,.7),(.95,.95,1),(.55,.5,.48),(.75,.12,.07),(.12,.2,.65),(.25,.24,.26),TC,TC])
    F_=np.zeros((EH,EW,3))
    for passo,n,forza in((4,26000,.42),(9,5000,.34),(26,520,.22)):
        h_,w_=EH//passo,EW//passo;g=np.zeros((h_,w_,3));xs=rn.integers(0,w_,n);ys=(h_*(.5-.004-rn.gamma(1.7,.028,n))).astype(int).clip(0)
        g[ys,xs]=pal[rn.integers(0,8,n)]*(rn.gamma(1.1,.6,n)*forza)[:,None];g=(g*2+np.roll(g,1,0)+np.roll(g,1,1))/2.6
        F_+=np.stack([np.asarray(Image.fromarray(g[...,k].astype('float32')).resize((EW,EH),Image.BICUBIC)) for k in range(3)],2).clip(0)
    zz=np.asarray(Image.fromarray(rn.random((10,46)).astype('float32')).resize((EW,EH),Image.BICUBIC));F_*=(np.clip(zz*2.2-.45,.08,1.5))[...,None]
    PULITA=E;E=F_*(.35+.65*liscio(np.abs(az),20,70))[...,None]      # da qui i coriandoli vanno con la folla
    # i coriandoli, fuori fuoco: colore della squadra e bianco
    for _ in range(64):
        a0,e0=rn.uniform(-180,180),rn.uniform(-14,46);k=rn.uniform(.8,2.6);
        if abs(a0)>14 or e0>22:box(a0,e0,k*rn.uniform(.7,1.7),k,.22*k,rn.uniform(.35,1.1),TC if rn.random()<.66 else (.95,.96,1))
    FOLLA=E;E=PULITA
    # la sala: finestre, muri e montanti obliqui, a bordo netto. La base vede solo la fascia fra -12 e +20 gradi.
    def muro(a0,wa,e0,e1_,pend,rad,c=(1,1,1),so=.35,giu=1.,lato=0):    # pend: gradi di lato per grado d'altezza; giu: quanto resta in fondo
        x=(az-(a0+pend*(el_-4)+.9*np.sin(el_/4.1+a0))+180)%360-180;k=(1-liscio(np.abs(x),wa/2-so,wa/2+so))*liscio(el_,e0-.35,e0+.35)*(1-liscio(el_,e1_-.35,e1_+.35))
        g=giu+(1-giu)*liscio(el_,e0,e0+22)
        if lato:g=g*(.03+.97*np.clip(.5+lato*x/wa,0,1)**2.1)      # muro in luce da una parte sola
        E[...]=E*(1-k[...,None])+(k*g*rad)[...,None]*np.array(c)
    CA,FR=(1,.95,.87),(.86,.94,1)
    # sala buia, poche luci grandi: una calda nel colore di chi ha vinto, una fredda, e due lame che staccano i bordi dal nero
    E[...]*=.22;B0,BL=(1,.98,.95),(.62,.80,1)
    CO=np.array(TC)*.86+.14*np.array((1,.72,.38))
    E[...]+=(.085*np.clip(np.sin(np.radians(az*5+el_*1.2+40)),0,1)**2*liscio(el_,-40,-6)*(1-liscio(el_,30,60)))[...,None]*np.array(BL)
    for a0,wa,p_,q,v in((-42,30,.35,1.5,1),(24,13,-.4,.9,-1),(84,30,-.35,1.5,-1),(-118,30,.4,1.4,1),(158,30,-.3,1.4,-1)):      # le calde
        muro(a0,wa,-2,19,p_,q,CO,.35,.75,v);muro(a0+v*wa*.30,wa*.16,-1,18,p_,q*1.15,CO*.55+.45,.5,.7);muro(a0,wa*1.05,-15,-3,-p_*1.6,q*.62,CO,1.2,.2,v)
    for a0,wa,p_,q,v in((-74,14,-.4,.55,-1),(-8,10,.5,.40,1),(52,14,.4,.55,1),(122,16,-.4,.6,-1),(-160,16,.4,.6,1)):      # le fredde
        muro(a0,wa,-2,30,p_,q,BL,.35,.6,v);muro(a0,wa,-30,-3,-p_*1.6,q*.6,BL,1.,.2,v)
    for a0,wa,q in((-131,7,1.5),(131,7,1.5),(-92,2.2,1.),(98,2.2,1.),(179,3,1.)):muro(a0,wa,-12,46,.2,q,B0,.2,.7)
    # sulla palla: una finestra fredda e morbida da un lato, una calda dall'altro, un filo di luce dall'alto
    box(40,47,30,20,6,3.4,BL);box(34,44,9,7,3,5,(.9,.96,1));box(-56,38,13,20,5,1.5,CO*.8+.2);box(150,46,60,16,7,1.6,BL);box(-140,46,50,16,7,.8,CO)
    FOLLA*=.16
    def imm(n,X):
        im=bpy.data.images.new(n,EW,EH,float_buffer=True,alpha=False);im.colorspace_settings.name='Linear Rec.709'
        px=np.ones((EH,EW,4),'float32');px[...,:3]=X;im.pixels.foreach_set(px.ravel());im.update();im.pack();return im
    return imm('sala',E),imm('folla',FOLLA)
SALA,FOLLA=ambiente()
if R_:
    t_=AR.node_tree;b_=t_.nodes['Principled BSDF'];t_.links.new(riflesso(t_,FOLLA),b_.inputs['Emission Color']);b_.inputs['Emission Strength'].default_value=.93
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;nt=w.node_tree;bg=nt.nodes['Background']
tc=nt.nodes.new('ShaderNodeTexCoord');mp=nt.nodes.new('ShaderNodeMapping');mp.inputs['Rotation'].default_value=(pi/2,0,0);en=nt.nodes.new('ShaderNodeTexEnvironment');en.image=SALA
nt.links.new(tc.outputs['Generated'],mp.inputs[0]);nt.links.new(mp.outputs[0],en.inputs[0]);nt.links.new(en.outputs[0],bg.inputs[0]);bg.inputs[1].default_value=1.
c=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',c);coll.objects.link(co);sc.camera=co;c.lens=100;c.sensor_width=36
el=math.radians(CAM['el']);D=CAM['d'];co.matrix_world=guarda((0,D*sin(el),D*cos(el)),(0,CAM['mira'],0))
r=sc.render;r.engine='CYCLES';r.resolution_x=r.resolution_y=PX;r.film_transparent=True;r.use_persistent_data=True
p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='OPTIX';p.get_devices()
for q in p.devices:q.use=q.type=='OPTIX'
cy=sc.cycles;cy.device='GPU';cy.samples=SPP;cy.use_adaptive_sampling=True;cy.adaptive_threshold=.02;cy.use_denoising=True;cy.denoiser='OPTIX' if MODO!='foto' else 'OPENIMAGEDENOISE'
cy.max_bounces=8;cy.glossy_bounces=6;cy.sample_clamp_indirect=10;cy.caustics_reflective=cy.caustics_refractive=False
sc.view_settings.view_transform='AgX';sc.view_settings.exposure=.45
try:sc.view_settings.look='AgX - Medium High Contrast'
except Exception as e:print(e)
r.image_settings.file_format='PNG';r.image_settings.color_mode='RGBA'
def scatta(g,nome):root.matrix_world=Matrix.Rotation(math.radians(g),4,'Y');r.filepath=f'{Q}/r/{nome}.png';bpy.ops.render.render(write_still=True)
t0=time.time()
if MODO=='foto':
    for g in os.environ.get('G','-25').split(','):scatta(float(g),f'f{KID}_{g}')
else:
    for i in range(NF):
        if not os.path.exists(f'{Q}/r/g{KID}_{i:03d}.png'):scatta(-360*i/NF,f'g{KID}_{i:03d}')
print('render',round(time.time()-t0,1))
