# Gli anelli dei campioni. uso: python anello.py ANELLO MODO [px] [campioni] [fotogrammi]
# MODO: prova (3 viste) | giro (tutta la rotazione) | foto (una, di tre quarti)
import bpy,bmesh,math,os,sys,random
import numpy as np
from mathutils import Matrix,Vector
from math import pi,sin,cos,hypot
KID=sys.argv[1];ANNO=int(KID[:4])   # ANELLO: un anno (2025) o anno-squadra-titoli (2027-lasers-5)
MODO=sys.argv[2];PX=int(sys.argv[3]) if len(sys.argv)>3 else 600
SPP=int(sys.argv[4]) if len(sys.argv)>4 else 64;NF=int(sys.argv[5]) if len(sys.argv)>5 else 72
Q=os.path.dirname(os.path.abspath(__file__))
LOGHI=os.path.join(Q,'..','..','Team Logo','');os.makedirs(f'{Q}/r',exist_ok=True)
G,B='gold','white'
# k lati, p arrotondamento, a/b semiassi, giri = file di pietre attorno, titolo n.
C={
2019:dict(t='lasers',rom='I',  k=4,p=2.04,a=1.31,b=1.56,met=G,met2=G,giri=1,smalto='#101010',pietre=['d'],     sc='127.64 - 102.96',n=1),
2020:dict(t='sommo', rom='II', k=6,p=11,a=1.32,b=1.56,met=B,met2=B,giri=1,smalto='#004C54',pietre=['t'],sc='202.62 - 161.30',n=1),
2021:dict(t='capi',  rom='III',k=6,p=13,a=1.33,b=1.58,met=G,met2=G,giri=1,smalto='#0B1F3A',pietre=['d'],     sc='144.42 - 127.38',n=1),
2022:dict(t='sommo', rom='IV', k=6,p=20,a=1.34,b=1.60,met=B,met2=G,giri=2,smalto='#004C54',pietre=['d','t'],sc='129.50 - 127.78',n=2),
2023:dict(t='lasers',rom='V',  k=8,p=16,a=1.36,b=1.54,met=G,met2=G,giri=2,smalto='#101010',pietre=['d','k'], sc='121.08 - 115.36',n=2),
2024:dict(t='lasers',rom='VI', k=4,p=2.04,a=1.35,b=1.64,met=G,met2=B,giri=2,smalto='#101010',pietre=['y','d'], sc='150.88 - 99.28',n=3),
2025:dict(t='capi',  rom='VII',k=6,p=9,a=1.37,b=1.62,met=B,met2=G,giri=2,smalto='#0B1F3A',pietre=['d','o'], sc='148.74 - 136.90',n=2),
2026:dict(t=None,rom='VIII',k=6,p=11,a=1.36,b=1.58,met='grezzo',met2='grezzo',giri=1,smalto='#050505',pietre=[None],sc='',n=0),
}.get(ANNO)
if '-' in KID:          # le finali non ancora giocate: squadra e titoli si sanno, punti e avversaria no
    _,t_,n_=KID.split('-');dispari=ANNO%2
    C=dict(t=t_,n=int(n_),sc='',giri=2,rom={2026:'VIII',2027:'IX',2028:'X'}[ANNO],
        met={'capi':B,'lasers':G,'sommo':B,'oscurus':G}[t_] if not dispari else {'capi':G,'lasers':B,'sommo':B,'oscurus':B}[t_],
        met2={'capi':G,'lasers':B,'sommo':B,'oscurus':G}[t_] if not dispari else {'capi':G,'lasers':G,'sommo':G,'oscurus':G}[t_],
        smalto={'capi':'#0B1F3A','lasers':'#101010','sommo':'#004C54','oscurus':'#7A0A22'}[t_],
        pietre=['d',{'capi':'o','lasers':'y' if not dispari else 'k','sommo':'t','oscurus':'r'}[t_]],
        **{2026:dict(k=6,p=11,a=1.36,b=1.60),2027:dict(k=4,p=2.04,a=1.35,b=1.64),2028:dict(k=10,p=36,a=1.36,b=1.62)}[ANNO])
elif C is None:C=dict(t=None,rom={2027:'IX',2028:'X'}[ANNO],met='grezzo',met2='grezzo',giri=1,smalto='#050505',pietre=[None],sc='',n=0,**{2027:dict(k=4,p=2.04,a=1.35,b=1.62),2028:dict(k=10,p=36,a=1.36,b=1.60)}[ANNO])
GREZZO=C['t'] is None
NOME={'lasers':['LASERS'],'sommo':['SOMMO'],'capi':['CAPI','DEI PIANETI'],'oscurus':['OSCURUS'],None:['']}[C['t']]
random.seed(ANNO)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;coll=sc.collection
root=bpy.data.objects.new('root',None);coll.objects.link(root)
def lin(h):
    c=[int(h[i:i+2],16)/255 for i in(1,3,5)];return tuple(x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in c)+(1,)
def mat(n,**k):
    m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF']
    for a,v in k.items():b.inputs[a.replace('_',' ')].default_value=v
    return m
def metallo(n,c,r):
    m=mat(n,Base_Color=c,Metallic=1.,Roughness=r);t=m.node_tree;b=t.nodes['Principled BSDF']
    nz=t.nodes.new('ShaderNodeTexNoise');nz.inputs['Scale'].default_value=9;co=t.nodes.new('ShaderNodeTexCoord')
    bu=t.nodes.new('ShaderNodeBump');bu.inputs['Strength'].default_value=.035;bu.inputs['Distance'].default_value=.05
    t.links.new(co.outputs['Object'],nz.inputs['Vector']);t.links.new(nz.outputs[0],bu.inputs['Height']);t.links.new(bu.outputs[0],b.inputs['Normal']);return m
ORO=(1.0,.66,.27,1);BIA=(.83,.82,.80,1)
M={G:metallo('oro',ORO,.13),B:metallo('bianco',BIA,.12),
   'goldS':metallo('oroS',(.75,.45,.15,1),.38),'whiteS':metallo('biaS',(.42,.42,.43,1),.38)}
M['grezzo']=metallo('grezzo',(.10,.10,.11,1),.34);M['fondoG']=metallo('fondoG',(.025,.025,.028,1),.30);M['grezzoS']=M['grezzoL']=metallo('grezzoL',(.16,.16,.17,1),.42)
def smalto(h,r=.12):
    k='sm'+h
    if k not in M:M[k]=mat(k,Base_Color=tuple(x**1.4*.5 for x in lin(h)[:3])+(1,),Roughness=.26,Coat_Weight=.28,Coat_Roughness=.05,Specular_IOR_Level=.3)
    return M[k]
def fuoco(h):      # lo smalto del logo: piatto, quindi quasi opaco o fa da specchio alle luci
    k='fu'+h
    if k not in M:M[k]=mat(k,Base_Color=tuple(min(1,x**1.55*.52) for x in lin(h)[:3])+(1,),Roughness=.42,Specular_IOR_Level=.22)
    return M[k]
def pietra(k,c,ior):
    m=bpy.data.materials.new(k);m.use_nodes=True;t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial')
    g=t.nodes.new('ShaderNodeBsdfGlass');g.inputs['IOR'].default_value=ior;g.inputs['Color'].default_value=c;g.inputs['Roughness'].default_value=0
    y=t.nodes.new('ShaderNodeBsdfGlossy');y.inputs['Roughness'].default_value=.0;y.inputs['Color'].default_value=c if k!='d' else(1,1,1,1)
    x=t.nodes.new('ShaderNodeMixShader');x.inputs[0].default_value=.30 if k=='d' else .25
    t.links.new(g.outputs[0],x.inputs[1]);t.links.new(y.outputs[0],x.inputs[2]);e=t.nodes.new('ShaderNodeEmission');e.inputs[0].default_value=c;e.inputs[1].default_value=.006 if k=='d' else .012 if k!='k' else 0
    ad=t.nodes.new('ShaderNodeAddShader');t.links.new(x.outputs[0],ad.inputs[0]);t.links.new(e.outputs[0],ad.inputs[1]);t.links.new(ad.outputs[0],o.inputs[0]);M[k]=m
pietra('d',(1,1,1,1),2.42);pietra('t',(.02,.62,.58,1),1.77);pietra('k',(.04,.04,.045,1),1.77);pietra('y',(1,.80,.22,1),2.1);pietra('o',(1,.22,.01,1),1.9);pietra('r',(.85,.01,.05,1),1.8)
M['goldL']=metallo('oroL',(1,.72,.34,1),.27);M['whiteL']=metallo('biaL',(.93,.92,.90,1),.34);LET=M[C['met2']+'L'];M['whiteT']=metallo('biaT',(.44,.44,.45,1),.26)
MET,MET2=M[C['met']],M[C['met2']];SCAVO=M[C['met']+'S'];SMA=smalto(C['smalto']);OPA=mat('opaco',Base_Color=tuple(x**1.4*.42 for x in lin(C['smalto'])[:3])+(1,),Roughness=.55,Specular_IOR_Level=.22)

def oggetto(me,mats,mw=None):
    o=bpy.data.objects.new(me.name,me);coll.objects.link(o)
    if mats:
        ix=[p.material_index for p in me.polygons];me.materials.clear()
        for m in mats:me.materials.append(m)
        me.polygons.foreach_set('material_index',ix)
    o.parent=root
    if mw is not None:o.matrix_world=mw
    return o
def mesh(n,V,F,mi=None,ang=32):
    me=bpy.data.meshes.new(n);me.from_pydata(V,[],F);me.update()
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
    if mi:
        for q in range(max(mi)+1):me.materials.append(None)
        me.polygons.foreach_set('material_index',mi)
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons));me.set_sharp_from_angle(angle=math.radians(ang));return me
def terna(o,ex,ey,ez,s=1):
    m=Matrix((ex*s,ey*s,ez*s)).transposed().to_4x4();m.translation=o;return m

# ---------- il gambo: dito = asse Y, faccia = +Z
DITO=.84;H=.62;PERNO=.50   # raggio interno, altezza in piu' della testata, asse di rotazione
def rho(f):
    if C['k']==0:return 1.
    k,p=C['k'],C['p'];o=0
    return sum(max(0,cos(f-o-2*pi*i/k))**p for i in range(k))**(-1/p)
def meta_y(x):   # quanto e' alta la testata a quell'ascissa
    return max(rho(f)*C['b']*sin(f) for f in[i*pi/720 for i in range(361)] if rho(f)*C['a']*cos(f)>=x)
a_=C['a'];WT=C['b']*.74      # il gambo si apre a triangolo fino a toccare la testata
XC=sorted((abs(rho(f)*C['b']*sin(f)),rho(f)*a_*cos(f)) for f in[i*pi/720 for i in range(361)])
XY,XX=[p[0] for p in XC],[p[1] for p in XC]
def cala(y,z):     # le spalle seguono il contorno della testata
    t=min(max((z-.0)/1.25,0),1);return t*t*(3-2*t)*max(0,a_-float(np.interp(abs(y),XY,XX)))
def wz(z):return .40+(WT-.40)*min(1,max(0,(z+.95)/2.30))**1.12
P=[(x,z,wz(z)) for x,z in((0,-1.20),(.56,-1.07),(.96,-.72),(1.17,-.20),(a_*.94,.34),(a_*.99,.88),(a_*1.004,1.30),(a_*.985,1.485),(0,1.49))]
def cr(p0,p1,p2,p3,t):return tuple(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3) for a,b,c,d in zip(p0,p1,p2,p3))
meta=[]
PP=[(-P[1][0],P[1][1],P[1][2])]+P+[(-P[-2][0],P[-2][1],P[-2][2])]
for i in range(1,len(PP)-2):
    for j in range(24):meta.append(cr(PP[i-1],PP[i],PP[i+1],PP[i+2],j/24))
meta.append(P[-1])
L=[0]
for a,b in zip(meta,meta[1:]):L.append(L[-1]+hypot(b[0]-a[0],b[1]-a[1]))
LT=L[-1]
def su(s):   # arco dal fondo → x,z,w,tangente (lato +X)
    s=min(max(s,0),LT);i=max(0,min(len(L)-2,int(np.searchsorted(L,s))-1));t=(s-L[i])/(L[i+1]-L[i])
    a,b=meta[i],meta[i+1];x,z,w=(a[j]+(b[j]-a[j])*t for j in range(3));h=hypot(b[0]-a[0],b[1]-a[1])
    return x,z,w,(b[0]-a[0])/h,(b[1]-a[1])/h
def s_di(z):return next(L[i] for i in range(len(meta)) if meta[i][1]>=z and meta[i][0]>.9)
SA,SB=s_di(-.74),s_di(1.33)
EAG=ANNO in(2020,2022,2023) and '-' not in KID or KID[:-2] in('2026-sommo','2027-sommo','2028-sommo','2026-oscurus','2028-oscurus','2027-capi','2028-lasers')
def wp(s_):  # mezza larghezza del pannello
    w=su(s_)[2];return w*.70 if EAG else w*.66
def liscia(a,b,x):t=min(max((x-a)/(b-a),0),1);return t*t*(3-2*t)
giro=[]
NS=300 if MODO!='sagoma' else 40
for lato in(1,-1):
    r=[LT*i/NS for i in range(NS+1)]
    if lato<0:r=r[::-1][1:-1]
    for s in r:
        x,z,w,tx,tz=su(s);giro.append((x*lato,z,w,tz*lato,-tx,s))
V=[];F=[];mi=[]
sez=None
for x,z,w,nx,nz,s in giro:
    d=.075*liscia(SA-.03,SA,s)*(1-liscia(SB-.02,SB+.01,s));lip=w-wp(s)
    prof=[(-w,-.05),(-w+.03,0),(-w+lip,0),(-w+lip+.025,-d),(0,-d),(w-lip-.025,-d),(w-lip,0),(w-.03,0),(w,-.05)]
    R=hypot(x,z);ux,uz=x/R,z/R
    for v,h in prof:V.append((x+nx*h-math.copysign(cala(v,z),x)*min(1,abs(x)/.9),v,z+nz*h))
    w=w*(1-.34*liscia(-.5,1.0,z))
    for v in(w-.0,w*.94,0,-w*.94,-w+.0):
        rr=DITO if abs(v)<w*.97 else DITO+.05
        V.append((ux*rr,v,uz*rr))
K=14;n=len(giro)
for i in range(n):
    j=(i+1)%n;sm=(giro[i][5]+giro[j][5])/2
    for k in range(K):
        F.append((i*K+k,i*K+(k+1)%K,j*K+(k+1)%K,j*K+k));mi.append(1 if k in(3,4) and SA-.01<sm<SB else 0)
oggetto(mesh('gambo',V,F,mi),[MET,OPA]);SG=[(V,F)]

def lato_fr(lato,s,u,h=0):   # terna sul fianco con l'anello in piedi: ey sale verso la testa, ex va a destra
    x,z,w,tx,tz=su(s);ez=Vector((tz*lato,0,-tx));ey=Vector((tx*lato,0,tz));ex=ey.cross(ez)
    return Vector(((x-cala(u,z))*lato,0,z))+ex*u+ez*h,ex,ey,ez
# ---------- testata
NA=360 if MODO!='sagoma' else 72;A,BB=C['a'],C['b']
def orlo(f,d):r=rho(f);return r*cos(f)*(A-d),r*sin(f)*(BB-d)
g2=C['giri'];Z0=1.27+H
pila=[(.17,.96,0),(.09,1.10,0),(.075,1.18,0),(0,1.49,0),(-.020,1.495,0),(-.020,1.535,0),(0,1.54,0),(.0,1.545,5),(.0,Z0-.125,5),(0,Z0-.120,0),(-.020,Z0-.115,0),(-.020,Z0-.075,0),(0,Z0-.07,0),(0,Z0,0),(.022,Z0+.028,0)]
if g2>1:pila+=[(.034,Z0+.028,0),(.044,Z0,1),(.140,Z0+.012,1),(.150,Z0+.045,0),(.168,Z0+.050,0)];d,z=.168,Z0+.050
else:pila+=[(.045,Z0+.034,0)];d,z=.045,Z0+.034
BW=.315 if g2>1 else .335                     # il bordo delle scritte: largo e in salita
BA=(d+.012,z-.028);BF=(d+BW,z+.120)
pila+=[(*BA,2),(*BF,2),(d+BW+.008,z+.150,0),(d+BW+.034,z+.156,0),(d+BW+.044,z+.105,1)]
CD,CZ=d+BW+.044,z+.105
def lungo(d,N=2880):
    q=[orlo(2*pi*i/N,d) for i in range(N+1)];l=[0]
    for a,b in zip(q,q[1:]):l.append(l[-1]+hypot(b[0]-a[0],b[1]-a[1]))
    return q,l
_,lb0=lungo((BA[0]+BF[0])/2)
PAR=.365*lb0[-1]                               # quanto e' lunga la fascia di ogni parola
PN=.27*lb0[-1]
def in_nome(i):
    s_=lb0[min(i,2880)];L_=lb0[-1];return min(s_,L_-s_)<PN/2 or abs(s_-lb0[1440])<PN/2
def in_smalto(i):
    s_=lb0[min(i,2880)];L_=lb0[-1];return min(s_,L_-s_)<PAR/2 or abs(s_-lb0[1440])<PAR/2
IB=pila.index((*BA,2));I0=pila.index((0,Z0,0));WA=(.006,Z0-.055);WB=(BF[0]-.012,BF[1]-.150)
V=[];F=[];mi=[]
for ip,(dd,zz,_) in enumerate(pila):
    for i in range(NA):
        d_,z_=dd,zz
        if in_smalto(i*2880//NA):
            if ip==I0:d_,z_=0,WA[1]
            elif I0<ip<=IB:d_,z_=WA[0]*(ip-I0)/(IB-I0),WA[1]+.002*(ip-I0)
            elif ip==IB+1:d_,z_=WB
        if ip<=2 and abs(orlo(2*pi*i/NA,0)[1])<WT*.93:d_+=.15
        if _==5 and in_nome(i*2880//NA):d_=.035
        x,y=orlo(2*pi*i/NA,d_);V.append((x,y,z_))
for r in range(len(pila)-1):
    for i in range(NA):j=(i+1)%NA;F.append((r*NA+i,r*NA+j,(r+1)*NA+j,(r+1)*NA+i));
    for i in range(NA):
        q=pila[r+1][2];mi.append((4 if pila[r][2]==5 and in_nome(i*2880//NA) else 0) if q==5 else q if q!=2 or in_smalto(i*2880//NA) else 3)
F.append([(len(pila)-1)*NA+i for i in range(NA)]);mi.append(1);F.append([i for i in range(NA)][::-1]);mi.append(0)
oggetto(mesh('testata',V,F,mi),[MET,M['fondoG' if GREZZO else 'white'],SMA,M['fondoG' if GREZZO else 'white'],OPA]);SG.append((V,F))
if MODO=='sagoma':
    import struct
    vv=[];ff=[]
    V=SG[1][0]          # le lettere sporgono dallo scavo: la sagoma segue la loro cima, non il fondo
    for i in range(NA):
        if in_smalto(i*2880//NA):
            for q,su_ in((IB,.10),(IB+1,.125)):x,y,z=V[q*NA+i];V[q*NA+i]=(x,y,z+su_)
    for V,F in SG:
        me=mesh('sg',V,F);me.calc_loop_triangles();b0=len(vv)
        vv+=[(v.co+v.normal*.014-Vector((0,0,PERNO)))[:] for v in me.vertices];ff+=[b0+i for t in me.loop_triangles for i in t.vertices]
    # il logo sporge: un tetto sopra il campo
    b0=len(vv);zt=CZ+.27
    for dd,zz in((CD-.03,CZ-.03),(CD-.03,CZ+.16),(CD+.06,zt)):
        for i in range(NA):   # in alto le gemme dei trofei escono dal campo e stanno piu' su
            k_=0 if GREZZO else liscia(*((.62,.80) if C['n']<4 else (.05,.35)),sin(2*pi*i/NA));x,y=orlo(2*pi*i/NA,dd-.19*k_);vv.append((x,y,zz+k_*(.10 if zz>CZ else .05)-PERNO))
    vv.append((0,0,zt-PERNO))
    if not GREZZO:
        for q in(0,1):
            for i in range(NA):j=(i+1)%NA;p0=b0+q*NA;ff+=[p0+i,p0+j,p0+NA+j,p0+i,p0+NA+j,p0+NA+i]
        ff+=[q for i in range(NA) for q in(b0+2*NA+i,b0+2*NA+(i+1)%NA,b0+3*NA)]
    open(f'{Q}/r/s{KID}.bin','wb').write(struct.pack('<II',len(vv),len(ff))+np.array([c*20000/2 for v in vv for c in v],'<i2').tobytes()+np.array(ff,'<u2').tobytes())
    print('sagoma',len(vv),len(ff)//3);sys.exit()

# ---------- pietre
def brillante():
    V=[(0,0,-.43)];F=[]
    def an(r,z,n,o):
        i=len(V);V.extend((r*cos(2*pi*(j+o)/n),r*sin(2*pi*(j+o)/n),z) for j in range(n));return i
    n=8;g=an(.5,0,16,0);g1=an(.5,.02,16,0);c=an(.385,.105,8,.5);t=an(.275,.16,8,0);p=an(.27,-.2,8,.5)
    for i in range(16):F.append((g+i,g+(i+1)%16,g1+(i+1)%16,g1+i))
    for i in range(8):
        a,b=2*i,(2*i+1)%16;e=(2*i+2)%16;h=(i-1)%8;m=(i+1)%8
        F+=[(g1+a,g1+b,c+i),(g1+b,g1+e,c+i),(g1+a,c+i,t+i,c+h),(c+i,t+m,t+i)]
        F+=[(g+b,g+a,p+i),(g+e,g+b,p+i),(g+a,p+h,0,p+i)]
    F.append([t+i for i in range(8)]);me=bpy.data.meshes.new('br');me.from_pydata(V,[],F);me.update()
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free();return me
BR=brillante();TAG={}
def gemma(k,o,ex,ey,ez,dia,castone=False):
    if k is None:grano(o-ez*dia*.30,dia*.40,MET);return   # il posto della pietra, vuoto
    if castone:grano(o-ez*dia*.60,dia*.60,M['whiteL'])
    if k not in TAG:TAG[k]=BR.copy();TAG[k].materials.append(M[k])
    a=random.random()*6.3;x=ex*cos(a)+ey*sin(a);y=ez.cross(x)
    t=Vector([random.gauss(0,.035) for _ in range(3)]);z=(ez+t).normalized();x=(x-z*x.dot(z)).normalized();y=z.cross(x)
    oggetto(TAG[k],None,terna(o,x,y,z,dia))
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1);sf=bpy.context.object;SF=sf.data;SF.polygons.foreach_set('use_smooth',[True]*len(SF.polygons));bpy.data.objects.remove(sf)
SFM={}
def grano(o,r,m):
    if m.name not in SFM:SFM[m.name]=SF.copy();SFM[m.name].materials.append(m)
    oggetto(SFM[m.name],None,Matrix.Translation(o)@Matrix.Scale(r,4))
X,Y,Z=Vector((1,0,0)),Vector((0,1,0)),Vector((0,0,1))
def lungo(d,N=2880):
    q=[orlo(2*pi*i/N,d) for i in range(N+1)];l=[0]
    for a,b in zip(q,q[1:]):l.append(l[-1]+hypot(b[0]-a[0],b[1]-a[1]))
    return q,l
def corona(d,z,dia,k,passo=1.1):
    q,l=lungo(d);n=round(l[-1]/(dia*passo))
    for i in range(n):
        for h,dove in((0,'g'),(.5,'p')):
            j=int(np.searchsorted(l,l[-1]*(i+h)/n));j=min(j,len(q)-1);x,y=q[j]
            if in_smalto(min(j+14,2880)) or in_smalto(max(j-14,0)):continue
            if dove=='g':gemma(k,Vector((x,y,z)),X,Y,Z,dia)
            else:
                e=hypot(x,y)
                for s in(-1,1):grano(Vector((x*(1+s*dia*.36/e),y*(1+s*dia*.36/e),z+.012)),.0135,MET)
if g2>1:corona(.092,Z0+.030,.096,C['pietre'][0])

q_,l_=lungo(-.004)
def attorno(passo):
    n=round(l_[-1]/passo)
    for i in range(n):
        j=min(int(np.searchsorted(l_,l_[-1]*i/n)),len(q_)-2);p,q=q_[j],q_[j+1];t=Vector((q[0]-p[0],q[1]-p[1],0)).normalized();yield Vector((p[0],p[1],0)),t,Vector((t.y,-t.x,0))
def fila(z,d_):       # il fianco della testata si stringe verso la fascia
    return d_ if z>=1.49 else .075*(1.49-z)/.31
def corda(z,r_,p_):
    for o,t,nn in attorno(p_):
        if abs(o.y)>wz(z)*.98:grano(o-nn*fila(z,0)+Z*z,r_,MET)
corda(1.20,.0235,.052)
ZM=(1.545+Z0-.125)/2;HM=Z0-.125-1.545;grande=C['pietre'][-1] if ANNO!=2024 else 'y'
q0,l0=lungo(-.004);LT0=l0[-1]
def sul(s_):       # punto della cintura a quell'arco
    s_%=LT0;j=min(int(np.searchsorted(l0,s_)),2879);p,q=q0[j],q0[j+1];t=Vector((q[0]-p[0],q[1]-p[1],0)).normalized();return Vector((p[0],p[1],0)),t,Vector((t.y,-t.x,0))
PN*=LT0/lb0[-1];BL=3*.098+.03
for c_ in(0,LT0/2):
    for e in(-1,1):                            # i blocchetti di diamanti ai capi del nome
        for i in range(3):
            for j in(-1,1):o,t,nn=sul(c_+e*(PN/2+.045+i*.098));gemma(None if GREZZO else 'd',o+Z*(ZM+j*.050)+nn*.012,t,Z,nn,.092)
    c1=c_+LT0/4;lib=LT0/2-PN-2*BL-.10;dm_=.205;n=int(lib/(dm_*1.12))   # sopra e sotto le pietre grosse
    for i in range(n):
        o,t,nn=sul(c1+(i-(n-1)/2)*lib/n);gemma(grande,o+Z*ZM+nn*.014,t,Z,nn,dm_)
        for e in(-1,1):
            for k in(-1,1):grano(o+t*k*lib/n/2+Z*(ZM+e*.075)+nn*.010,.022,MET)
nf_=math.atan2(.075,.32)
for q in(-.072,.072):                          # sotto due file di diamanti, sul tratto che si stringe
    z_=1.352+q
    for i,(o,t,nn) in enumerate(attorno(.118)):
        if abs(o.y)<wz(z_)+.02:continue
        up=(Z*cos(nf_)+nn*sin(nf_)).normalized();fu=(nn*cos(nf_)-Z*sin(nf_)).normalized()
        gemma(None if GREZZO else 'd',o-nn*fila(z_,0)+Z*z_+fu*.012+(t*.059 if q>0 else t*0),t,up,fu,.108)
# ---------- scritte: un carattere alla volta, ognuno appoggiato dritto dov'e'
FO={w:bpy.data.fonts.load(f'{Q}/font/Cinzel{w}.ttf') for w in(700,900)};FO['A']=bpy.data.fonts.load(f'{Q}/font/Archivo.ttf')
CA={}
def lettera(c,w=900):
    if(c,w) not in CA:
        u=bpy.data.curves.new('t','FONT');u.body=c;u.font=FO[w];u.size=1;u.extrude=.05;u.bevel_depth=.012;u.bevel_resolution=1;u.resolution_u=8
        o=bpy.data.objects.new('t',u);coll.objects.link(o);bpy.context.view_layer.update()
        me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()));bpy.data.objects.remove(o)
        me.polygons.foreach_set('use_smooth',[False]*len(me.polygons))
        x=[v.co.x for v in me.vertices] or [0,.3];CA[c,w]=(me,min(x),max(x))
    return CA[c,w]
CAP=.70
def riga(t,w,tr):
    p=0;o=[]
    for c in t:
        if c==' ':p+=.30;continue
        me,a,b=lettera(c,w);o.append((c,p+(b-a)/2,(a+b)/2));p+=b-a+tr
    return o,p-tr
def scrivi(t,larg,dove,m,alt,w=900,tr=.09,sp=1.,ril=.026,alza=0.,stringi=False):
    """alt = altezza delle maiuscole; larg = larghezza massima; dove(u) → terna nel punto u"""
    o,l=riga(t,w,tr);s=min(alt/CAP,larg/l);cs=1.
    if stringi:s=alt/CAP;cs=min(1.,larg/(l*s))
    for c,p,cx in o:
        q,ex,ey,ez=dove((p-l/2)*s*cs);q=q+ez*alza;me=lettera(c,w)[0]
        k=(m.name,c,w)
        if k not in CA:CA[k]=me.copy();CA[k].materials.append(m)
        mw=terna(q-ex*cx*s*cs-ey*CAP/2*s,ex*cs,ey,ez,s);oggetto(CA[k],None,mw@Matrix.Diagonal((1,1,max(sp,ril/(.062*s)),1)))
    return l*s
def fascia(f0,verso,A_=None,B_=None):
    A_,B_=A_ or BA,B_ or BF;dm=(A_[0]+B_[0])/2;zm=(A_[1]+B_[1])/2;pend=math.atan2(B_[1]-A_[1],B_[0]-A_[0]);qb,lb=lungo(dm)
    s0=lb[round(f0/(2*pi)*2880)]
    def f(u):
        s=(s0-u*verso)%lb[-1];j=min(int(np.searchsorted(lb,s)),2879);a,b=qb[j],qb[j+1]
        t=Vector((b[0]-a[0],b[1]-a[1],0)).normalized();fu=Vector((t.y,-t.x,0))
        ey=(fu*cos(pend)-Z*sin(pend))*verso;ex=-t*verso;return Vector((a[0],a[1],zm)),ex,ey,ex.cross(ey)
    return f
_,lb=lungo((BA[0]+BF[0])/2)
_,lw=lungo((WA[0]+WB[0])/2);PW=PAR*lw[-1]/lb[-1]
LW=hypot(WB[0]-WA[0],WB[1]-WA[1]);print('fascia',round(LW,3),round(PW,2))
for t,f,tr in(('TOPINA',pi,.26),('CHAMPIONS',0,.075)):
    scrivi(t,PW-.16,fascia(f,1,WA,WB),LET,LW*.80,'A',tr,1.,.115,.075,True)
dg=.088;f0=fascia(pi/2,1)                      # i pannelli di pietre, tre file sfalsate
for c0 in(pi/2,3*pi/2):
    f0=fascia(c0,1);lib=(lb[-1]-2*PAR)/2-.05
    for k_,q in enumerate((-.092,0,.092)):
        n=int(lib/(dg*1.07))-(k_%2)
        for i in range(n):
            o,ex,ey,ez=f0((i-(n-1)/2)*dg*1.07);gemma(None if GREZZO else 'd',o+ey*q+ez*.014,ex,ey,ez,dg)
            grano(o+ey*(q+.046)+ex*.047+ez*.016,.012,MET)
    for e in(-1,1):                            # il listello che chiude la parola
        for j in range(9):o,ex,ey,ez=f0(e*(lib/2+.035));grano(o+ey*(j-4)*.034+ez*.012,.021,MET)
# ---------- fianchi
def mandorla(f,la=.60):
    c,s_=abs(cos(f)),abs(sin(f));R=(1+la*la)/(2*la);k=R-la   # due archi che si toccano in punta
    b_=k*s_;return -b_+math.sqrt(max(0,b_*b_-(k*k-R*R)))
MARQ=BR.copy()
for v_ in MARQ.vertices:
    q=hypot(v_.co.x,v_.co.y)
    if q>1e-6:
        f=math.atan2(v_.co.y,v_.co.x);m_=mandorla(f);v_.co.x*=m_;v_.co.y*=m_
        if v_.co.z>.15:v_.co.x*=.62;v_.co.y*=.62;v_.co.z=.27      # tavola piccola e corona alta: tante facce inclinate
        elif v_.co.z>.09:v_.co.x*=.95;v_.co.y*=.95;v_.co.z=.165
MARQ.materials.append(M['d'])
def prisma(pt,z0,z1,sm=.015):   # un contorno pieno col bordo smussato
    n=len(pt);V=[(x,y,z0) for x,y in pt]+[(x,y,z1-sm) for x,y in pt];cx_=sum(p[0] for p in pt)/n;cy_=sum(p[1] for p in pt)/n
    for x,y in pt:h=hypot(x-cx_,y-cy_);V.append((x-(x-cx_)/h*sm,y-(y-cy_)/h*sm,z1))
    F=[(a*n+i,a*n+(i+1)%n,(a+1)*n+(i+1)%n,(a+1)*n+i) for a in(0,1) for i in range(n)]+[[2*n+i for i in range(n)]];return V,F
TRO={}
def trofeo(o,ex,ey,ez,h,m,vuoto=False,pi_=1.,viso=0,su_=0.):
    """h = altezza tutta; o = centro della base"""
    if m.name not in TRO:
        # base rastremata a tre facce, con lo spigolo in mezzo
        V=[(-.205,0,0),(.205,0,0),(-.095,.66,0),(.095,.66,0),(-.205,0,.05),(.205,0,.05),(-.095,.66,.05),(.095,.66,.05),(.045,0,.135),(.025,.66,.115)]
        F=[(4,8,9,6),(8,5,7,9),(0,4,6,2),(1,3,7,5),(0,1,5,8,4),(2,6,9,7,3)]
        a_=mesh('tb',V,F,None,10);a_.materials.append(m)
        V,F=prisma([(-.245,-.035),(.245,-.035),(.225,.03),(-.225,.03)],0,.10);b_=mesh('tz',V,F,None,30);b_.materials.append(m)
        pt=[];
        for i in range(48):f=2*pi*i/48;q=mandorla(f);pt.append((q*cos(f)*.262,q*sin(f)*.262+math.copysign(.0,sin(f))))
        pt=[(x*1.05,y*1.16) for x,y in pt];V,F=prisma(pt,0,.13,.012);c_=mesh('tp',V,F,None,30);c_.materials.append(m);TRO[m.name]=(a_,b_,c_)
    if viso:
        a_,b_,c_=TRO[m.name];lx=.55;pl=viso;oggetto(a_,None,terna(o,ex*lx,ey,ez*.35,h));oggetto(b_,None,terna(o,ex*lx*1.05,ey,ez*.55,h))
        if not vuoto:
            for j in range(9):
                t=.055+j*.069;hw=(.205-.110*t/.66)*lx*h
                for c in(-1,0,1):gemma('d',o+ey*t*h+ex*c*hw*.62+ez*(.047 if c==0 else .036)*h*.62,ex,ey,ez,min(.078,hw*.60))
        g=math.radians(68);u=ex*cos(g)+ey*sin(g);w_=ez.cross(u);cp=o+ey*((.66+.18*pl)*h+su_)
        if su_:      # la palla sta piu' alta del campo e passa sopra il bordo: sotto ha il suo piede
            oggetto(a_,None,terna(o+ey*su_,ex*lx,ey,ez*.34,h));oggetto(c_,None,terna(cp-ez*.02,u*.93,w_*.93,ez*(.12/.13/(h*pl*1.28)),h*pl*1.28));cp=cp+ez*.085
        for q in(1.0,.80):oggetto(c_,None,terna(cp+ez*(1.0-q)*.10*h,u*q,w_*q*(1.12 if q==1 else 1),ez*.5,h*pl*1.28))
        k_=h*pl*.262*1.17
        if vuoto:return
        for i in range(20):
            f=2*pi*(i+.5)/20;q=mandorla(f,.66);gemma('d',cp+u*q*cos(f)*k_+w_*q*sin(f)*k_*1.12+ez*(.0835*h*pl+.012),ex,ey,ez,.058)
        oggetto(MARQ,None,terna(cp+ez*(.105*pl*h+.03),u,w_*1.1,ez*.9,h*pl*.49));return
    a_,b_,c_=TRO[m.name];mw=terna(o,ex,ey,ez*pi_,h);oggetto(a_,None,mw);oggetto(b_,None,mw)
    g=math.radians(52);u=ex*cos(g)+ey*sin(g);w_=ez.cross(u);cp=o+(ey*.80+ex*.012)*h;oggetto(c_,None,terna(cp,u,w_,ez*pi_,h))
    if vuoto:oggetto(c_,None,terna(cp+ez*.10*h,u*.8,w_*.8,ez*.6,h))
    else:oggetto(MARQ,None,terna(cp+ez*.150*pi_*h,u,w_,ez*max(.62,pi_),h*.505))
FO['S']=bpy.data.fonts.load(f'{Q}/font/Graduate.ttf')
_fatta=lettera
def lettera(c,w=900):            # Graduate e' sottile: si ingrassa
    if w=='S' and(c,w) not in CA:
        u=bpy.data.curves.new('t','FONT');u.body=c;u.font=FO['S'];u.size=1;u.extrude=.05;u.offset=.016;u.bevel_depth=.008;u.bevel_resolution=1;u.resolution_u=8
        o=bpy.data.objects.new('t',u);coll.objects.link(o);bpy.context.view_layer.update()
        me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()));bpy.data.objects.remove(o)
        x=[v.co.x for v in me.vertices] or [0,.3];CA[c,w]=(me,min(x),max(x))
    return _fatta(c,w)
FON=-.075                        # fondo del pannello
PH=SB-SA                         # t: 0 in fondo, 1 sotto la testata
def pan(lato,t,u,h=0):return lato_fr(lato,SA+t*PH,u,FON+h)
def mezza(t):return wp(SA+t*PH)
def testo(lato,t,al,x,w='A',tr=.07,u0=0.,lg=None,ril=.040,m=None):
    lg=lg or 2*(mezza(t-al/PH/2)-.05);scrivi(x,lg,lambda u:pan(lato,t,u0+u),m or LET,al,w,tr,1.,ril,.012,True)
def pezzo(lato,pt,h0,h1,m,sm=.006):   # un contorno (u, t in unita' vere dal fondo) steso sulla curva del fianco
    V,F=prisma(pt,h0,h1,sm);W_=[]
    for u,v,h in V:o,_,_,ez=lato_fr(lato,SA+v,u,FON+h);W_.append(tuple(o))
    oggetto(mesh('pz',W_,F,None,30),[m])
def barra(lato,p,q,g,h0,h1,m,sm=.006):
    d=Vector((q[0]-p[0],q[1]-p[1]));n_=max(1,int(abs(d.y)/.12));e=Vector((-d.y,d.x)).normalized()*g/2
    A_=[(p[0]+d.x*i/n_,p[1]+d.y*i/n_) for i in range(n_+1)]
    pezzo(lato,[(x-e.x,y-e.y) for x,y in A_]+[(x+e.x,y+e.y) for x,y in A_[::-1]],h0,h1,m,sm)
ST='d' if not GREZZO else None
def tratto(lato,p,q,g,dia,meno=0):         # asta del numero: metallo con una fila di diamanti
    barra(lato,p,q,g,.0,.045,LET);l=hypot(q[0]-p[0],q[1]-p[1]);n_=max(1,int(l/(dia*1.06)))
    for i in range(n_-meno):
        k=(i+.5)/n_;o,ex,ey,ez=lato_fr(lato,SA+p[1]+(q[1]-p[1])*k,p[0]+(q[0]-p[0])*k,FON+.052);gemma(ST,o,ex,ey,ez,dia)
LARGH={'I':.15,'V':.46,'X':.46}
def romano(lato,t,al,x,largo):
    LARGH['X']=.62 if x=='X' else .46;lt=sum(LARGH[c] for c in x)+.05*(len(x)-1);k=min(1,largo/lt);u=-lt*k/2;b=t*PH-al/2;g=.112*min(1,.35+.65*k);dia=g*.80
    for c in x:
        w=LARGH[c]*k;m=u+w/2;y0,y1=b+g/2,b+al-g/2
        if c=='I':tratto(lato,(m,b),(m,b+al),g,dia)
        if c=='V':
            tratto(lato,(u+g*.5,b+al),(m,b),g,dia);tratto(lato,(u+w-g*.5,b+al),(m,b),g,dia,1)
        if c=='X':
            tratto(lato,(u+g*.5,b),(u+w-g*.5,b+al),g,dia);d=Vector((-(w-g),al));c0=Vector((m,b+al/2));f=.5-.115/ (al*1.0)*.75
            for e in(-1,1):tratto(lato,tuple(c0+d*e*(.5-f)),tuple(c0+d*e*.5),g,dia)
        u+=w+.05*k
def ellisse(cx_,cy_,rx,ry,a0,a1,n_=40):return[(cx_+rx*cos(a0+(a1-a0)*i/n_),cy_+ry*sin(a0+(a1-a0)*i/n_)) for i in range(n_+1)]
def anello_(lato,cx_,cy_,r0,r1,h0,h1,m,n_=48,a0=0,a1=2*pi):   # corona ellittica a spicchi
    for i in range(n_):
        f0,f1=a0+(a1-a0)*i/n_,a0+(a1-a0)*(i+1)/n_
        pezzo(lato,[(cx_+r[0]*cos(f),cy_+r[1]*sin(f)) for r,f in((r0,f0),(r1,f0),(r1,f1),(r0,f1))],h0,h1,m,.0)
def stadio_fuori(lato,y,k=1.):      # catino visto dall'alto: anelli, muro ad archi, torri faro
    rx,ry=.43*k,.155*k;mu=.125*k
    for i,(q,h) in enumerate(((1,.062),(.86,.048),(.72,.036))):anello_(lato,0,y,(rx*(q-.105),ry*(q-.105)),(rx*q,ry*q),0,h,LET,44)
    pezzo(lato,ellisse(0,y,rx*.50,ry*.50,0,2*pi*39/40,39),0,.012,LET,.0)
    for i in(-2,-1,0,1,2):barra(lato,(i*rx*.17,y-ry*.42*math.sqrt(1-(i*.34)**2)),(i*rx*.17,y+ry*.42*math.sqrt(1-(i*.34)**2)),.010,.012,.018,OPA,.001)
    n_=17
    for i in range(n_+1):            # colonne del muro
        f=pi+pi*i/n_;x,z_=rx*.985*cos(f),y+ry*sin(f);barra(lato,(x,z_-mu),(x,z_),.017*k,0,.050,LET,.003)
    pezzo(lato,ellisse(0,y-mu,rx,ry,pi,2*pi)+ellisse(0,y-mu-.030*k,rx,ry,2*pi,pi),0,.056,LET,.004)
    pezzo(lato,ellisse(0,y-mu*.45,rx,ry,pi,2*pi)+ellisse(0,y-mu*.45-.016*k,rx,ry,2*pi,pi),0,.046,LET,.003)
    for x,d in((-.92,0),(.92,0),(-.55,.75),(.55,.75)):
        z_=y+ry*(d+.15);barra(lato,(x*rx,z_),(x*rx,z_+.20*k),.014,0,.034,LET,.003);barra(lato,(x*rx-.055*k,z_+.225*k),(x*rx+.055*k,z_+.225*k),.055*k,0,.050,LET,.006)
def stadio_dentro(lato,y0,y1,campo=True):   # le due tribune che scappano verso il fondo, col campo in mezzo
    H_=y1-y0;hz=y0+H_*.50
    for e in(-1,1):
        for i in range(6):           # gradoni, dalla fila bassa a quella in cima
            a,b=i/6,(i+.72)/6
            wl=lambda q:mezza((y0+H_*q)/PH)-.045
            zf=lambda q:y0+H_*(.16+.84*q);zl=lambda q:hz+H_*.30*q
            pt=[(e*(wl(.16+.84*a)),zf(a)),(e*(wl(.16+.84*b)),zf(b)),(e*(.155+.02*b),zl(b)),(e*(.155+.02*a),zl(a))]
            pezzo(lato,pt,0,.024+.009*i,LET,.004)
        for j in range(3):           # pali sopra la tribuna
            x=e*(wl(1)-.03-j*.13);z_=zf(1)-(j*.13)*.35;barra(lato,(x,z_-.02),(x+e*.02,z_+.11-j*.02),.020,0,.060,LET,.004)
    if campo:
        b=mezza(y0/PH)-.05;pezzo(lato,[(-b,y0),(b,y0),(.135,hz-.02),(-.135,hz-.02)],0,.016,LET,.003)
        for i in range(1,6):
            q=1-(1-i/6)**1.6;z_=y0+(hz-.02-y0)*q;w=b+(.135-b)*q;barra(lato,(-w*.96,z_),(w*.96,z_),.010,.012,.021,OPA,.001)
def coppa(lato,u,y,h):o,ex,ey,ez=lato_fr(lato,SA+y,u,FON);trofeo(o,ex,ey,ez,h,LET)
# il nome nella fascia sotto le lettere grandi, dritto con l'anello in piedi
def cinta(lato):
    def f(u):o,t,nn=sul((0 if lato>0 else LT0/2)+u);return o+Z*ZM-nn*.035,t,Z,nn
    return f
def cintura(lato,x):scrivi(x,PN-(.62 if len(x)>11 else .26),cinta(lato),LET,HM*.80,'A',.10 if len(x)>8 else .22,1.,.050,.012,True)
RIV={2019:('CAPI',),2020:('LASERS',),2021:('OSCURUS',),2022:('OSCURUS',),2023:('OSCURUS',),2024:('SOMMO',),2025:('LASERS',)}
if GREZZO:
    cintura(1,'TOPINA LEAGUE');cintura(-1,'SUPER BOWL');romano(-1,.62,.52,C['rom'],1.0);testo(1,.62,.30,str(ANNO),'A',.06)
else:
    N1=' '.join(NOME);nt=C['n'];GIOCATA=bool(C['sc']);p1,p2=C['sc'].split(' - ') if GIOCATA else ('','')
    PASSO,ALTA={4:(.315,.60),5:(.25,.50),6:(.21,.43)}.get(nt,(0,0))
    # lato squadra
    cintura(1,N1)
    if EAG:
        stadio_dentro(1,.42,1.62)
        for i in range(nt):coppa(1,(i-(nt-1)/2)*(PASSO or (.34 if nt<3 else .30)),1.92-ALTA if ALTA else 1.02 if nt<3 else 1.10,ALTA or (.88 if nt<3 else .78))
        testo(1,.10,.17,f'{nt}X' if nt>1 else '1ST','A',.06)
    else:
        for i in range(nt):coppa(1,(i-(nt-1)/2)*(PASSO or (.44 if nt>2 else .52)),1.99-ALTA if ALTA else 1.26,ALTA or .76)
        stadio_fuori(1,.90,1.18);testo(1,.155,.20,f'{nt}X' if nt>1 else '1ST','A',.06)
    # lato della finale: squadre e punti in alto, numero in diamanti, anno, bilancio della stagione
    if not GIOCATA:testo(-1,.90,.125,'TOPINA LEAGUE','A',.06)
    for e,t_,p in((-1,NOME[0],p1),(1,RIV[ANNO][0],p2)) if GIOCATA else ():
        w=mezza(.86)-.07;testo(-1,.93,.115,t_,'A',.05,e*w/2,w*.88);testo(-1,.845,.120,p,'A',.05,e*w/2,w*.92)
    cintura(-1,'SUPER BOWL');romano(-1,.565,.56,C['rom'],2*mezza(.45)-.14)
    testo(-1,.20,.28,str(ANNO),'A',.06)
# pietre attorno al pannello
for lato in(1,-1):
    if EAG:                      # Eagles: cornice larga di diamantini, tre file
        dg=.088
        for r_ in range(3):
            t=SA-.02+(r_%2)*dg/2
            while t<SB+.08:
                for e in(-1,1):
                    w0=wp(max(t,SA));w1=su(t)[2];la_=(w1-w0-.03)/dg
                    if r_<int(la_+.25):o,ex,ey,ez=lato_fr(lato,t,e*(w0+.045+r_*dg*.98),.008);gemma(ST,o,ex,ey,ez,dg*.95)
                t+=dg*1.03
        for r_ in range(2):
            y=SA-.085-r_*dg*.95;w=su(y)[2];n_=int((2*w-.10)/dg)
            for i in range(n_):o,ex,ey,ez=lato_fr(lato,y,(i-(n_-1)/2)*dg*1.02,.008);gemma(ST,o,ex,ey,ez,dg*.95)
    else:                        # Patriots: una fila di diamanti che rimpiccioliscono scendendo
        t=SB-.02
        while t>SA+PH*.30:
            w0,w1=wp(t),su(t)[2];dia=min(.20,(w1-w0)*.62)
            t-=dia*.55
            for e in(-1,1):
                o,ex,ey,ez=lato_fr(lato,t,e*((w0+w1)/2+.0),.012);gemma(ST,o,ex,ey,ez,dia)
                for a in(-1,1):grano(o+ey*dia*.52+ex*a*dia*.30,.018,MET)
            t-=dia*.55
        for s_ in(SB+.0,):pass

def faccia():
    global cx,cy,W,H,al,ys,xs,LARG,morb,SCL,ZL
    # ---------- il logo sulla faccia
    im=bpy.data.images.load(f'{Q}/logo/{C["t"]}.png');W,H=im.size
    al=np.empty(W*H*4,np.float32);im.pixels.foreach_get(al);al=al.reshape(H,W,4)[...,3]
    ys,xs=np.where(al>.4);cx,cy=(xs.min()+xs.max())/2,(ys.min()+ys.max())/2
    # la scala piu' grande che sta dentro il campo
    LARG=CD-C.get('fuori',.05)
    def dentro_scala():
        f=np.arctan2(ys-cy,xs-cx);r=np.hypot(xs-cx,ys-cy);i=np.argsort(-r)[:20000:20];m=1e9
        for j in range(0,len(xs),97):
            x,y=orlo(math.atan2((ys[j]-cy)/1,(xs[j]-cx)/1),LARG)
            fr=hypot(x,y)/max(hypot(xs[j]-cx,ys[j]-cy),1e-6);m=min(m,fr)
        return m
    best=0
    for dx in range(-60,61,12):
        for dy in range(-60,61,12):
            c0=(cx,cy);cx+=dx;cy+=dy;v=dentro_scala()
            if v>best:best=v;cc=(cx,cy)
            cx,cy=c0
    cx,cy=cc;SCL=best*C.get('q',.86);RY=BB-CD;RX=A-CD
    cy+=C.get('giu',.17)*RY/SCL
    nt=C['n'];PL=.46 if nt<3 else .40 if nt==3 else {4:.41,5:.37,6:.33}[nt]
    if nt>3:         # col crescere dei trofei il logo lascia un po' di posto
        f_=(ys.min()-cy)*SCL;SCL*={4:.92,5:.88,6:.85}[nt];cy=ys.min()-f_/SCL
    def posa(su_):
        out=[]
        if nt>3:     # tante gemme: una corona lungo il bordo di sopra, ogni trofeo col piede verso il centro
            for i in sorted(range(nt),key=lambda i:-abs(i-(nt-1)/2)):
                e=i-(nt-1)/2;f=pi/2-e*math.radians({4:31,5:27.5,6:24.5}[nt]);x,y=orlo(f,CD+.24);b0=Vector((x*.34,-RY*.90,CZ+.006*abs(e)));d_=Vector((x,y,b0.z))-b0
                ht=d_.length/(.66+.18*PL);ey=d_.normalized();out.append((b0,ey.cross(Z),ey,ht,e))
            return out
        for i in sorted(range(nt),key=lambda i:-abs(i-(nt-1)/2)):
            e=i-(nt-1)/2;giu_=abs(e)*.24 if nt>2 else (.0 if i else .16)
            x0=e*(.46 if nt>2 else .44)*RX/.9;al0=(.97 if nt<3 else .98)*RY-giu_;ht=(al0+RY*.90-abs(e)*.10)/(.66+.36*PL)
            g=-e*(.13 if nt>2 else .08);ex=X*cos(g)+Y*sin(g);ey=Y*cos(g)-X*sin(g);b0=Vector((x0,al0,CZ))-ey*ht*(.66+.36*PL)
            out.append((b0,ex,ey,ht,e))
        return out
    lx_,ly_=(xs[::53]-cx)*SCL,(ys[::53]-cy)*SCL
    for q_ in range(0,17):       # quanto salgono: finche' il logo non le tocca piu'
        SU=.16+q_*.015;sotto=0
        for b0,ex,ey,ht,e in posa(0):
            g=math.radians(68);o_=b0+ey*((.66+.18*PL)*ht+SU);u=ex*cos(g)+ey*sin(g);w_=Z.cross(u)
            p1=(lx_-o_.x)*u.x+(ly_-o_.y)*u.y;p2=(lx_-o_.x)*w_.x+(ly_-o_.y)*w_.y
            sotto+=((p1/(.262*PL*ht+.045))**2+(np.abs(p2)/(.175*PL*ht+.05))**1.35<1).sum()
        if sotto==0:break
    print('gemme',ANNO,'su di',round(SU,3),'coperte',sotto)
    MT=[]
    for b0,ex,ey,ht,e in posa(0):
        trofeo(b0+Z*(.0 if e else .012),ex,ey,Z,ht,M['whiteT'],False,1.,PL,SU);MT.append((b0+ey*SU,ex,ey,ht))
    # la sagoma dei trofei nella maschera, cosi' le pietre ci girano attorno
    yy,xx=np.mgrid[0:H,0:W];px_=(xx-cx)*SCL;py_=(yy-cy)*SCL;solo=al.copy()
    for b0,ex,ey,ht in MT:
        u_=((px_-b0.x)*ex.x+(py_-b0.y)*ex.y)/ht;v_2=((px_-b0.x)*ey.x+(py_-b0.y)*ey.y)/ht
        solo[(np.abs(u_)<.120-.09*v_2)&(v_2>-.04)&(v_2<.7)]=1
        gg=math.radians(68);v_3=v_2-(.66+.18*PL);p1=u_*cos(gg)+v_3*sin(gg);p2=-u_*sin(gg)+v_3*cos(gg);solo[(p1/(.345*PL))**2+(np.abs(p2)/(.235*PL))**1.35<1]=1
    def sfoca(a,r):
        k=np.exp(-np.arange(-3*r,3*r+1)**2/(2*r*r));k/=k.sum()
        a=np.apply_along_axis(lambda v:np.convolve(v,k,'same'),0,a);return np.apply_along_axis(lambda v:np.convolve(v,k,'same'),1,a)
    def cresci(px):return sfoca((al>.4).astype(float),px)>.03
    def contorno(field,li):   # marching squares: anelli chiusi
        f=field-li;seg={}
        H_,W_=f.shape
        def ip(a,b,pa,pb):t=a/(a-b);return(pa[0]+(pb[0]-pa[0])*t,pa[1]+(pb[1]-pa[1])*t)
        s=f>0;cod=s[:-1,:-1]*1+s[:-1,1:]*2+s[1:,1:]*4+s[1:,:-1]*8
        T={1:[(3,0)],2:[(0,1)],3:[(3,1)],4:[(1,2)],5:[(3,2),(1,0)],6:[(0,2)],7:[(3,2)],8:[(2,3)],9:[(2,0)],10:[(0,3),(2,1)],11:[(2,1)],12:[(1,3)],13:[(1,0)],14:[(0,3)]}
        for y,x in zip(*np.where((cod>0)&(cod<15))):
            e=lambda k:{0:('h',y,x),1:('v',y,x+1),2:('h',y+1,x),3:('v',y,x)}[k]
            for a,b in T[int(cod[y,x])]:seg[e(a)]=e(b)
        def pt(k):
            t,y,x=k
            return ip(f[y,x],f[y,x+1],(x,y),(x+1,y)) if t=='h' else ip(f[y,x],f[y+1,x],(x,y),(x,y+1))
        out=[]
        while seg:
            a,b=seg.popitem();q=[a]
            while b!=q[0] and b in seg:q.append(b);b=seg.pop(b)
            out.append([pt(k) for k in q])
        return out
    morb=sfoca((al>.4).astype(float),5)
    def area(q):return abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(q,q[1:]+q[:1])))/2
    def lastra(soglia,z0,z1,bev,m,min_a=900):
        cu=bpy.data.curves.new('lastra','CURVE');cu.dimensions='2D';cu.fill_mode='BOTH'
        qs=sorted(contorno(morb,soglia),key=area,reverse=True)
        for q in qs[:1]:
            q=q[::3];s=cu.splines.new('POLY');s.points.add(len(q)-1);s.use_cyclic_u=True
            for p,(x,y) in zip(s.points,q):p.co=((x-cx)*SCL,(y-cy)*SCL,0,1)
        cu.extrude=(z1-z0)/2-bev;cu.bevel_depth=bev;cu.bevel_resolution=3;o=bpy.data.objects.new('lastra',cu);coll.objects.link(o);bpy.context.view_layer.update()
        me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()));bpy.data.objects.remove(o)
        me.polygons.foreach_set('use_smooth',[True]*len(me.polygons));me.set_sharp_from_angle(angle=math.radians(50));oggetto(me,[m],Matrix.Translation((0,0,(z0+z1)/2)))
    ZL=CZ+.175
    lastra(.055,CZ-.02,ZL,.018,MET2)
    largo=sfoca((al>.4).astype(float),17);tieni=morb;morb=largo;lastra(.022,CZ+.02,ZL-.030,.014,MET2);morb=tieni
    q=max(contorno(largo,.115),key=area);q=[((x-cx)*SCL,(y-cy)*SCL) for x,y in q];q.append(q[0]);ll=[0]
    for a_,b_ in zip(q,q[1:]):ll.append(ll[-1]+hypot(b_[0]-a_[0],b_[1]-a_[1]))
    n=round(ll[-1]/.054)
    for i in range(n):
        x,y=q[min(int(np.searchsorted(ll,ll[-1]*i/n)),len(q)-1)];gemma('d',Vector((x,y,ZL-.018)),X,Y,Z,.050)
    solo[largo>.02]=1
    # gli strati del disegno: ognuno un gradino, smalti lucidi e metallo
    TINTE={'steel':'met','white':'met','beard':'met','trim':'met','steel-light':'met','rim':'met','edge':None}
    TINTE={'steel':'whiteL','steel-light':'whiteL','white':'whiteL','rim':'whiteL','beard':'whiteL','trim':G,'edge':None,'laser':'y!','lens':'y!'}
    prima=set(bpy.data.objects)
    bpy.ops.import_curve.svg(filepath=LOGHI+f'team_{C["t"]}.svg') if hasattr(bpy.ops.import_curve,'svg') else None
    nuovi=[o for o in bpy.data.objects if o not in prima and o.type=='CURVE']
    import re
    svg=open(LOGHI+f'team_{C["t"]}.svg').read();vb=float(re.search(r'viewBox="0 0 (\S+)',svg)[1])
    gr=[(g,f,b.count('<path')) for g,f,b in re.findall(r'<g id="([^"]+)" fill="([^"]+)">(.*?)</g>',svg,re.S)]
    print('gruppi',gr,'curve',len(nuovi),[tuple(round(v,3) for v in o.dimensions) for o in nuovi[:3]],nuovi[0].scale[:],nuovi[0].matrix_world.translation[:])
    i=0;UN=800/vb
    for kg,(g,f,q) in enumerate(gr):
        for o in nuovi[i:i+q]:
            if TINTE.get(g,1) is None or g=='edge':bpy.data.objects.remove(o);continue
            cu=o.data;mm=o.matrix_world.copy();sx=1
            for c_ in list(o.users_collection):c_.objects.unlink(o)
            coll.objects.link(o)
            cu.dimensions='2D';cu.fill_mode='BOTH';cu.resolution_u=5
            # metri dell'importatore → pixel del logo (800) → anello
            k=mm.to_scale().x;PM=UN/(vb and FATT) if False else None
            o['g']=g;o['k']=kg;o['f']=f
        i+=q
    vivi=[o for o in coll.objects if 'g' in o]
    bpy.context.view_layer.update()
    mn=[1e9,1e9];mx=[-1e9,-1e9]
    for o in vivi:
        for b in o.bound_box:
            p=o.matrix_world@Vector(b);mn=[min(mn[0],p.x),min(mn[1],p.y)];mx=[max(mx[0],p.x),max(mx[1],p.y)]
    # i colori coprono la sagoma: stessa scatola del disegno senza il filo grigio
    KS=(xs.max()-xs.min())*SCL/(mx[0]-mn[0])*.985
    for o in vivi:
        g=o['g'];cu=o.data;h=.012+.010*o['k'];s=KS*o.matrix_world.to_scale().x
        cu.extrude=h/2/s if s else .01;cu.bevel_depth=.0028/s;cu.bevel_resolution=1;cu.offset=-.0022/s
        w=o.matrix_world.copy();c0=Vector(((mn[0]+mx[0])/2-((xs.min()+xs.max())/2-cx)*SCL/KS,(mn[1]+mx[1])/2-((ys.min()+ys.max())/2-cy)*SCL/KS,0))
        cu.materials.clear();t=TINTE.get(g)
        m=M[t] if t in(G,B,'whiteL') else fuoco(o['f'])
        cu.materials.append(m);o.parent=root
        o.matrix_world=Matrix.Translation((0,0,ZL-.004+h/2))@Matrix.Diagonal((KS,KS,KS,1))@Matrix.Translation(-c0)@w

    # ---------- il pave' attorno al logo
    dia=.104;R3=dia*1.07;off=sfoca((solo>.4).astype(float),5)
    lim=(dia/2)/SCL
    cam=sfoca((solo>.4).astype(float),max(2,lim*.55))
    np_=0;MESSE=[]
    for r in range(-30,31):
        for c in range(-30,31):
            x=(c+(r%2)/2)*R3;y=r*R3*.866
            f=math.atan2(y/(BB-CD),x/(A-CD));rr=hypot(x/(A-CD),y/(BB-CD))
            if rr>rho(f)-dia*.55/(A-CD):continue
            u,v=int(x/SCL+cx),int(y/SCL+cy)
            if 0<=u<W and 0<=v<H and cam[v,u]>.045:continue
            gemma('d',Vector((x,y,CZ+.022)),X,Y,Z,dia);np_+=1;MESSE.append((x,y,dia))
            for e in((.5*R3,.289*R3),(0,.577*R3)):
                px,py=x+e[0],y+e[1];f=math.atan2(py/(BB-CD),px/(A-CD))
                if hypot(px/(A-CD),py/(BB-CD))<rho(f)-.02:grano(Vector((px,py,CZ+.022)),.013,MET)
    for d2 in(.072,.052):
        cam2=sfoca((solo>.4).astype(float),max(2,d2/2/SCL*.5));g_=[]
        for r in range(-90,91):
            for c in range(-90,91):
                x,y=c*.012,r*.012;f=math.atan2(y/(BB-CD),x/(A-CD))
                if hypot(x/(A-CD),y/(BB-CD))>rho(f)-d2*.56/(A-CD):continue
                u,v=int(x/SCL+cx),int(y/SCL+cy)
                if 0<=u<W and 0<=v<H and cam2[v,u]>.05:continue
                g_.append((x,y))
        for x,y in g_:
            if all(hypot(x-p,y-q)>(d2+e)/2*1.03 for p,q,e in MESSE):gemma('d',Vector((x,y,CZ+.018)),X,Y,Z,d2);MESSE.append((x,y,d2));np_+=1
    print('pave',np_,'oggetti',len(coll.objects))

if not GREZZO:faccia()
else:trofeo(Vector((0,-(BB-CD)*.86,CZ)),X,Y,Z,(BB-CD)*1.72,LET,True)
# ---------- luci e camera (su = Y)
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(.02,.022,.028,1);bg.inputs[1].default_value=1
nt=w.node_tree;lp=nt.nodes.new('ShaderNodeTexCoord');gr_=nt.nodes.new('ShaderNodeSeparateXYZ');mr=nt.nodes.new('ShaderNodeMapRange');mr.inputs[1].default_value=-1;mr.inputs[2].default_value=1;mr.inputs[3].default_value=.01;mr.inputs[4].default_value=.10
nt.links.new(lp.outputs['Generated'],gr_.inputs[0]);nt.links.new(gr_.outputs[1],mr.inputs[0]);nt.links.new(mr.outputs[0],bg.inputs[1]);bg.inputs[0].default_value=(.92,.96,1,1)
def guarda(da,a):
    z=(Vector(da)-Vector(a)).normalized();x=Y.cross(z).normalized();y=z.cross(x);return terna(Vector(da),x,y,z)
def luce(da,lx,ly,e,c=(1,1,1),a=(0,0,.3)):
    l=bpy.data.lights.new('l','AREA');l.shape='RECTANGLE';l.size=lx;l.size_y=ly;l.energy=e;l.color=c;o=bpy.data.objects.new('l',l);coll.objects.link(o);o.matrix_world=guarda(da,a);o.visible_camera=False;return o
luce((-3.5,6,3.5),3.5,1.6,420,(1,.97,.92));luce((5,1.5,4),.7,5,240,(1,1,1));luce((-5.5,.5,2.5),.6,5,200,(.86,.93,1))
luce((0,-5,6.5),6,1.6,230,(1,.95,.88));luce((2.2,3.2,8),1.1,1.1,150);luce((0,3,-6),6,1.2,260,(.9,.95,1));luce((0,7,0),5,5,180)
luce((0,.6,12),7,2.4,170,(1,.98,.95));luce((-3,-2.5,9),1.2,3,150);luce((3.4,-1.2,9),.8,3,130)
for i in range(70):           # punti piccoli: sono loro a far scintillare le pietre
    f=random.uniform(-1.4,1.4);e=random.uniform(-.7,1.25);r=7;luce((r*sin(f)*cos(e),r*sin(e),r*cos(f)*cos(e)),.10,.10,20,random.choice([(1,1,1),(1,.9,.75),(.8,.9,1)]))
c=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',c);coll.objects.link(co);sc.camera=co;c.lens=100;c.sensor_width=36
el=math.radians(17);D=13.7;co.matrix_world=guarda((0,D*sin(el),D*cos(el)),(0,-.17,0))
r=sc.render;r.engine='CYCLES';r.resolution_x=r.resolution_y=PX;r.film_transparent=True;r.use_persistent_data=True
p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='OPTIX';p.get_devices()
for q in p.devices:q.use=q.type=='OPTIX'
cy_=sc.cycles;cy_.device='GPU';cy_.samples=SPP;cy_.use_adaptive_sampling=True;cy_.adaptive_threshold=.02;cy_.use_denoising=True;cy_.denoiser='OPTIX' if MODO!='foto' else 'OPENIMAGEDENOISE'
cy_.max_bounces=9;cy_.transmission_bounces=8;cy_.glossy_bounces=5;cy_.sample_clamp_indirect=12;cy_.caustics_reflective=cy_.caustics_refractive=False
sc.view_settings.view_transform='AgX';sc.view_settings.exposure=.62
try:sc.view_settings.look='AgX - Medium High Contrast'
except Exception as e:print(e)
r.image_settings.file_format='PNG';r.image_settings.color_mode='RGBA'
# gli oggetti del root sono stati messi con matrix_world a root fermo: gira solo il root
def scatta(g,nome):
    root.matrix_world=Matrix.Rotation(math.radians(g),4,'Y')@Matrix.Translation((0,0,-PERNO));r.filepath=f'{Q}/r/{nome}.png';bpy.ops.render.render(write_still=True)
import time;t0=time.time()
if MODO=='prova':
    for g in(0,-62,62):scatta(g,f'p{KID}_{g}')
elif MODO=='foto':
    for g in os.environ.get('G','-22').split(','):scatta(float(g),f'f{KID}_{g}')
else:
    a,b=int(os.environ.get('DA','0')),int(os.environ.get('A',NF))
    for i in range(a,b):
        if not os.path.exists(f'{Q}/r/g{KID}_{i:03d}.png'):scatta(-360*i/NF,f'g{KID}_{i:03d}')
print('render',round(time.time()-t0,1))
