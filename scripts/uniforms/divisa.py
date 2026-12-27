# L'armadietto di Schedule, pronto per il giocatore: il mobile del Locker Room col fondo di vetro, la maglia appesa (quella del Locker Room), i pantaloni
# (gamba su gamba, la striscia al centro) e i calzettoni stesi sulla seduta, che scendono oltre il bordo verso terra, e le scarpe.
# uso: python divisa.py CARTELLA [campioni]      (Python 3.13 con `pip install bpy==5.3.1 pillow`), dalla root del sito
# La maglia NON si rifa': si copiano gli strati di images/locker/ (solo letti). Il resto e' modellato qui.
# Escono tre file SENZA colori, da copiare in images/divisa/; li tinge js/ui/divisa-3d.js:
#   luce.webp   R = luce sulla stoffa, G = riflessi, B = sagoma
#   mappa.webp  il punto del cartamodello sotto ogni pixel (16 bit in due meta') + che pezzo e'
#   vetro.webp  l'armadietto: R = vetro e metallo, G = la luce dei LED (si tinge della squadra), B = quanto copre
import bpy,sys,os,time
import numpy as np
from math import pi,sin,cos
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
from PIL import Image
OUT=os.path.abspath(sys.argv[1]);SPP=int(sys.argv[2]) if len(sys.argv)>2 else 32;Q=int(os.environ.get('QUADRI',16));PASSO=.006
os.makedirs(OUT,exist_ok=True);t0=time.time()
DENS=640/.92                                   # pixel al metro: quelli del Locker Room
X1,Z0,Z1=.52,-.585,2.115                        # la finestra: x da -X1 a X1, metri; z=0 e' la seduta della panca
LARGO,FONDO,RIPIANO,CIMA=.49,.21,1.40,1.845     # mezza larghezza, mezza profondita', il ripiano del casco, il tetto
MAGLIA=.400                                    # dove arriva l'orlo della maglia
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;coll=sc.collection
def mesh(nome,V,F):
    m=bpy.data.meshes.new(nome);m.from_pydata(V,[],F);m.update();o=bpy.data.objects.new(nome,m);coll.objects.link(o);return o
def segna(o,U):
    """il punto del cartamodello di ogni vertice: (x, pezzo, y)"""
    a=o.data.attributes.new('stesa','FLOAT_VECTOR','POINT');a.data.foreach_set('vector',np.array(U,np.float32).ravel())

# ---------- pantaloni e calzettoni: tubi schiacciati che seguono una piega
_f=np.linspace(-.2,1,601);_n=np.exp(-(np.linspace(-.12,.12,121)/.045)**2);_n/=_n.sum()      # contorni senza spigoli
morbido=lambda s,S,P:float(np.interp(s,_f,np.convolve(np.pad(np.interp(_f,S,P),60,'edge'),_n,'valid')))
rng=np.random.default_rng(4);onde=[(rng.uniform(8,26),rng.uniform(5,20),rng.uniform(0,6.3),rng.uniform(.0002,.0007)) for _ in range(14)]
PIEGHE=.012;SC=1.2;BORDO,TONDO=-.245/SC,.022/SC              # la stoffa si simula in piccolo e poi si ingrandisce: il bordo davanti del cuscino
def tubo(pezzo,S,DAV,DIE,lungo,dietro,alto,dx,gira,capo=False):
    """steso da y=dietro fino al bordo, poi giu'; `alto` = quanto sta sopra il cuscino; capo: comincia dal fondo (il piede sta sulla seduta)"""
    R=TONDO+alto;piano=dietro-(BORDO+TONDO)
    def via(s):
        if s<piano:return dietro-s,alto,0.,1.
        if s<piano+pi/2*R:t=(s-piano)/R;return BORDO+TONDO-R*sin(t),-TONDO+R*cos(t),-sin(t),cos(t)
        return BORDO+TONDO-R,-TONDO-(s-piano-pi/2*R),-1.,0.
    V=[];U=[];F=[];W=[];ns=int(lungo/PASSO);n=int(2.1*max(b-a for a,b in zip(DAV,DIE))/PASSO)//2*2
    for i in range(ns+1):
        s=lungo*i/ns;q0=lungo-s if capo else s;a,b=morbido(q0,S,DAV),morbido(q0,S,DIE);y,z,ny,nz=via(s)
        for j in range(n):
            t=2*pi*j/n;c=cos(t);k=sin(t);h=.0052*(1 if k>=0 else -1)*abs(k)**.55
            x=(a+b)/2+(b-a)/2*(abs(c)**.9)*(1 if c>=0 else -1)
            h+=sum(q*sin(x*f+s*g+p+(0 if k>=0 else 2)) for f,g,p,q in onde)*min(1.,s/.08)
            # le pieghe di chi pende: verticali, nascono al bordo e crescono scendendo; davanti e dietro si muovono insieme
            giu=min(1.,max(0.,s-piano-.02)/.22);h+=PIEGHE*giu*(sin(x*62+3.2*s+dx*9)+.6*sin(x*103-5*s+1+dx*20)+.45*sin(x*31+9*s))*min(1.,(b-a)/.17)
            V.append((x+dx+gira*(s-piano),y+ny*h,z+nz*h));U.append((x,pezzo,q0))
            W.append(.30 if s<piano-.04 else .15 if s<piano+.08 else .11)      # libera del tutto si allunga e si stringe
    for i in range(ns):
        for j in range(n):q=(j+1)%n;F.append((i*n+j,i*n+q,(i+1)*n+q,(i+1)*n+j))
    return V,F,U,W
CAL=(1,[0,.05,.12,.20,.30,.45,.60,.72,.80],[-.104,-.108,-.120,-.127,-.124,-.110,-.097,-.090,-.086],[.104,.116,.142,.150,.136,.112,.096,.088,.084])
CLZ=(3,[0,.10,.20,.30,.40,.50],[-.050,-.054,-.055,-.050,-.044,-.042],[.050,.054,.055,.050,.044,.042])
V=[];F=[];U=[];peso=[]
for forma,*come in((CAL,.775,.170,.034,-.245,.0),(CAL,.750,.166,.011,-.238,.035),(CLZ,.50,.02,.012,-.052,-.05,True),(CLZ,.50,-.005,.012,.052,.06,True)):
    v,f,u,w=tubo(*forma,*come);o=len(V);V+=v;U+=u;peso+=w;F+=[tuple(i+o for i in x) for x in f]
stoffa=mesh('stoffa',V,F);segna(stoffa,U);g=stoffa.vertex_groups.new(name='ferma')
for i,w in enumerate(peso):g.add([i],w,'REPLACE')
# la panca su cui cade: il profilo del cuscino col bordo tondo, tirato in larghezza
pr=[(.3,0)]+[(BORDO+TONDO-TONDO*sin(a),-TONDO+TONDO*cos(a)) for a in np.linspace(0,pi/2,9)]+[(BORDO,-.105/SC),(BORDO+.03,-.115/SC),(BORDO+.03,-.6),(.3,-.6)];m=len(pr)
t=mesh('t',[(x,y,z) for x in(-.6,.6) for y,z in pr],[(i,(i+1)%m,m+(i+1)%m,m+i) for i in range(m)]+[tuple(range(m))[::-1],tuple(range(m,2*m))])
t.modifiers.new('c','COLLISION');t.collision.thickness_outer=.002;t.collision.cloth_friction=30;t.hide_render=True
sc.gravity=(0,0,-2.5)
c=stoffa.modifiers.new('stoffa','CLOTH');s=c.settings;s.quality=6;s.mass=.3;s.air_damping=2.5
s.tension_stiffness=s.compression_stiffness=30;s.shear_stiffness=6;s.bending_stiffness=.06;s.tension_damping=s.compression_damping=6;s.bending_damping=.4
s.vertex_group_mass='ferma';s.pin_stiffness=1.;s.shrink_min=s.shrink_max=-.015
q=c.collision_settings;q.collision_quality=3;q.distance_min=.002;q.use_self_collision=False
c.point_cache.frame_end=Q;sc.frame_start=1;sc.frame_end=Q
for f in range(1,Q+1):sc.frame_set(f)
def applica(o):
    dg=bpy.context.evaluated_depsgraph_get();dg.update();n=bpy.data.meshes.new_from_object(o.evaluated_get(dg));o.modifiers.clear();o.data=n
def liscia(o,n=1,sm=0):
    if sm:k=o.modifiers.new('s','SMOOTH');k.factor=.5;k.iterations=sm
    if n:u=o.modifiers.new('u','SUBSURF');u.levels=u.render_levels=n
    for p in o.data.polygons:p.use_smooth=True
applica(stoffa);liscia(stoffa,1,2);stoffa.scale=(SC,)*3
print('stoffa',round(time.time()-t0),'s',flush=True)

# ---------- le scarpe: scarpini bassi da football, senza marchi ne' disegni di marchi. Anelli che girano dalla punta (verticali)
# alla caviglia (orizzontali): ognuno va da SOTTO, che segue suola e tallone, a SOPRA, che segue il collo del piede. Tallone in x=0, punta in x=.30.
P=lambda x,a,b:float(np.interp(x,a,b))
SOTTO=[(.300,.047),(.296,.036),(.272,.026),(.222,.020),(.168,.021),(.115,.023),(.065,.025),(.025,.027),(.005,.038),(.000,.058),(.002,.085),(.008,.110),(.021,.131)]
SOPRA=[(.300,.047),(.299,.056),(.288,.066),(.264,.075),(.238,.081),(.212,.089),(.186,.101),(.163,.110),(.144,.118),(.128,.124),(.115,.128),(.104,.130),(.096,.130)]
GROSSO=[(x,) for x in(.004,.025,.038,.046,.047,.043,.039,.037,.036,.035,.033,.031,.029)]
FOTO=lambda x,y:((x-113)*.0003774,(505-y)*.0003774)               # dai pixel della foto ai metri
def curva(C,t):
    n=len(C)-1;u=max(0.,min(n-1e-6,t*n));i=int(u);f=u-i;q=[np.array(C[max(0,min(n,i+d))],float) for d in(-1,0,1,2)]
    return .5*(2*q[1]+(q[2]-q[0])*f+(2*q[0]-5*q[1]+4*q[2]-q[3])*f*f+(3*q[1]-q[0]-3*q[2]+q[3])*f**3)
def pelle(t,g,fuori=0.):
    """il punto della tomaia: t da punta a caviglia, g in gradi intorno all'anello (90 = il collo del piede, 270 = la suola)"""
    def p(t,g):
        c,k=cos(g*pi/180),sin(g*pi/180);h=(k+1)/2;a,b,w=curva(SOTTO,t),curva(SOPRA,t),curva(GROSSO,t)[0];q=max(0.,(t-.5)*2)
        x,z=a+(b-a)*h;d=max(0.,(t-.72)/.28);z-=.027*d*d*(3-2*d)*abs(c)**1.6      # ai lati il bordo scende sotto la caviglia
        return Vector((x,w*(1 if c>=0 else -1)*abs(c)**(.74+.2*q)*(1-(.36-.24*q)*h**1.6),z))
    o=p(t,g)
    if not fuori:return o
    t1=min(max(t,.02),.98);n=(p(t1+.01,g)-p(t1-.01,g)).cross(p(t1,g+3)-p(t1,g-3)).normalized();m=(curva(SOTTO,t1)+curva(SOPRA,t1))/2
    if n.dot(p(t1,g)-Vector((m[0],0,m[1])))<0:n=-n
    return o+n*fuori
SUOLA=([0,.03,.10,.16,.22,.26,.29,.303],[.032,.024,.020,.019,.017,.021,.033,.043])
LATO=([0,.006,.02,.045,.08,.12,.16,.20,.235,.265,.285,.297,.303],[.007,.020,.030,.034,.034,.034,.040,.047,.049,.045,.036,.022,.004])
def scarpa():
    pezzi=[];fisso=lambda n,q:[(0,4,q)]*n                          # colore pieno: un punto apposta del cartamodello
    def posa(V,F,U,spessore=0,lisci=1):
        o=mesh('scarpa',V,F);segna(o,U or [(v[0]-.15,4,v[2]) for v in V])
        if spessore:d=o.modifiers.new('d','SOLIDIFY');d.thickness=spessore;d.offset=0
        pezzi.append((o,lisci));return o
    def foglio(f,nu,nv,spessore,q=None):
        """f(u,v) -> punto, u e v da 0 a 1"""
        V=[f(i/nu,j/nv) for i in range(nu+1) for j in range(nv+1)];m=nv+1
        return posa(V,[(i*m+j,i*m+j+1,i*m+m+j+1,i*m+m+j) for i in range(nu) for j in range(nv)],fisso(len(V),q) if q else None,spessore)
    nx,nt=80,48
    anelli=lambda T,d:[pelle(t,360*j/nt,d) for t in T for j in range(nt)]
    giro=lambda n:[(i*nt+j,i*nt+(j+1)%nt,(i+1)*nt+(j+1)%nt,(i+1)*nt+j) for i in range(n-1) for j in range(nt)]
    posa(anelli(np.linspace(0,1,nx),0),giro(nx),None)
    V=anelli(np.linspace(1,.70,12),-.005);posa(V,giro(12),[(v[0]-.15,3.5,v[2]) for v in V])        # la fodera, in ombra
    V=[]                                                           # il bordo imbottito della caviglia
    for j in range(nt):
        g=360*j/nt;c=pelle(.995,g,-.0015);n=(pelle(.98,g,.004)-pelle(.98,g)).normalized();u=Vector((0,0,1))
        V+=[c+n*.0032*cos(2*pi*k/8)+u*.0032*sin(2*pi*k/8) for k in range(8)]
    posa(V,[(j*8+k,j*8+(k+1)%8,((j+1)%nt)*8+(k+1)%8,((j+1)%nt)*8+k) for j in range(nt) for k in range(8)],fisso(len(V),.45))
    # quello che sta sul fianco si disegna di profilo e si cala sulla tomaia: la fascia in rilievo e la conchiglia che sale sul tallone
    pv=anelli(np.linspace(0,1,160),0);albero=BVHTree.FromPolygons(pv,giro(160))
    def cala(x,z,l,fuori):
        for _ in range(30):
            q,n,_i,_d=albero.ray_cast(Vector((x,l*.2,z)),Vector((0,-l,0)))
            if q:return q+(n if n.y*l>0 else -n)*fuori
            z+=.001
        return Vector((x,0,z))
    for l in(-1,1):
        for A,B,C_,D_ in(((405,392),(585,424),(700,292),(585,262)),):
            def fascia(u,v):
                x,y=[(A[i]*(1-v)+B[i]*v)*(1-u)+(D_[i]*(1-v)+C_[i]*v)*u for i in(0,1)];return cala(*FOTO(x,y),l,.0010)
            foglio(fascia,20,8,.0026,.55)
        def conchiglia(u,v):
            x=134+400*u;y=P(x,(134,142,178,240,320,400,470,534),(325,310,304,342,384,413,427,434));return cala(*FOTO(x,y+(446-y)*v),l,.0014)
        foglio(conchiglia,40,8,.0034,.35)
    for l in(-1,1):foglio(lambda u,v:pelle(.35+.50*u,90+l*(27+4*u+(15-3*u)*v),.0010),22,5,.0026,.45)     # le file degli occhielli
    # la linguetta: segue il collo del piede sotto i lacci, poi esce all'indietro
    def lingua(u,v):
        t=.33+.80*u
        if t<=.90:return pelle(t,90+27*(2*v-1),.0008)
        a=pelle(.90,90+27*(2*v-1),.0008);k=(t-.90)/.23;return a+Vector((-.019*k,(2*v-1)*.003*k,.021*k-.005*(2*v-1)**4*k))
    foglio(lingua,30,12,.0055,.40)
    def tirante(u,v):                                              # la linguetta di stoffa sul tallone, ripiegata in fuori
        x,z=P(u,(0,.3,.5,1),(.020,.012,.007,.002)),P(u,(0,.3,.5,1),(.131,.134,.130,.108));return Vector((x,.0085*(2*v-1),z))
    foglio(tirante,12,3,.0032,.45)
    # i lacci: piatti, un po' di sbieco, e il fiocco
    for i in range(7):
        t0=.375+.070*i
        for l in((-1,1) if i in(0,6) else(1,) if i%2 else(-1,)):foglio(lambda u,v:pelle(t0+l*.020*(2*u-1)+.024*(v-.5),90+41*(2*u-1),.0036+.0024*sin(pi*u)+.0006*l),12,2,.0036,.30)
    for l in(-1,1):
        def cappio(u,v):
            a=2*pi*u;return pelle(.80-.070*sin(a/2)+.045*sin(a)+.020*(v-.5),90+l*(50*sin(a/2)),.0065+.010*sin(a/2))
        foglio(cappio,26,2,.0034,.30)
    foglio(lambda u,v:pelle(.785+.036*u,90+13*(2*v-1),.0085),4,4,.005,.30)
    # la suola: una conchiglia che abbraccia la tomaia, piu' alta su punta e tallone, sottile sotto l'arco
    xs=.304*(1-np.cos(np.linspace(0,pi,60)))/2;n=len(xs);V=[];F=[]
    alta=lambda x:P(x,[0,.02,.06,.13,.19,.25,.285,.304],[.012,.013,.012,.009,.008,.008,.007,.006])
    for z in(0,1):
        for l in(-1,1):V+=[(x,l*(P(x,*LATO)*(.93 if z==0 else 1.045)),P(x,*SUOLA)+(-.003 if z==0 else alta(x))) for x in xs]
    for i in range(n-1):F+=[(i,n+i,n+i+1,i+1),(i,i+1,2*n+i+1,2*n+i),(n+i,3*n+i,3*n+i+1,n+i+1)]
    posa(V,F,[(v[0]-.15,4,.35) for v in V],.003)                      # la x vera: dal tallone all'arco la suola ha un altro colore
    # i tacchetti: lame larghe alla base, raccordate alla suola
    for x,y,giu in((.030,.021,.002),(.064,.022,.002),(.166,.031,0),(.221,.038,0),(.264,.031,.007),(.286,.013,.020)):
        for l in(-1,1):
            z=P(x,*SUOLA)+.002;A=((.0190,.0120,0),(.0125,.0085,.22),(.0088,.0062,.55),(.0068,.0046,.93),(.0055,.0036,1.),(.0001,.0001,1.01))
            V=[(x-.0025*q+a*cos(2*pi*j/16),l*y+b*sin(2*pi*j/16),z-(z-giu)*q) for a,b,q in A for j in range(16)]
            posa(V,[(a*16+j,a*16+(j+1)%16,a*16+16+(j+1)%16,a*16+16+j) for a in range(5) for j in range(16)],[(v[0]-.15,4,.35) for v in V])
    for o,n in pezzi:liscia(o,n)
    return [o for o,_ in pezzi]
scarpe=[]
for x,y,gira in((-.005,.120,-6),(.118,-.055,-11)):
    M=Matrix.Translation((x,y,.001))@Matrix.Rotation(gira*pi/180,4,'Z')@Matrix.Scale(1.2,4)
    for o in scarpa():o.matrix_world=M;scarpe.append(o)

# ---------- l'armadietto: lastre di acrilico, il bordo prende luce; asta e gruccia di metallo
def scatola(x0,x1,y0,y1,z0,z1):
    return mesh('lastra',[(x,y,z) for z in(z0,z1) for y in(y0,y1) for x in(x0,x1)],[(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)])
S=.014;vetri=[scatola(-LARGO-.004,-LARGO+.002,-FONDO,FONDO,0,CIMA),scatola(LARGO-.002,LARGO+.004,-FONDO,FONDO,0,CIMA),scatola(-LARGO,LARGO,-FONDO,FONDO,RIPIANO-S,RIPIANO)]
fondo_v=scatola(-LARGO,LARGO,FONDO,FONDO+.008,0,CIMA)
def tondo(o,r):b=o.modifiers.new('b','BEVEL');b.width=r;b.segments=4;return o
neri=[tondo(o,.003) for o in(scatola(-.52,-LARGO,-FONDO-.02,-FONDO+.03,-.50,CIMA+.27),scatola(LARGO,.52,-FONDO-.02,-FONDO+.03,-.50,CIMA+.27),      # i montanti
    scatola(-LARGO,LARGO,-FONDO-.015,-FONDO+.03,CIMA,CIMA+.27),scatola(-LARGO,LARGO,-FONDO-.012,-FONDO+.01,RIPIANO-.030,RIPIANO),                   # l'insegna e il bordo del ripiano
    scatola(-LARGO,LARGO,-FONDO+.005,FONDO,-.450,-.12))]+[tondo(scatola(-LARGO+.004,LARGO-.004,-FONDO-.035,FONDO,-.105,0),.022)]                 # il cassetto e il cuscino
def filo(P,r,chiuso=False):
    c=bpy.data.curves.new('f','CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=5;s=c.splines.new('POLY');s.points.add(len(P)-1)
    for p,q in zip(s.points,P):p.co=(*q,1)
    o=bpy.data.objects.new('f',c);coll.objects.link(o);return o
ASTA=RIPIANO-.045;COLLO=MAGLIA+.895
metalli=[filo([(-LARGO,0,ASTA),(LARGO,0,ASTA)],.0085)]
metalli.append(filo([(.0,0,COLLO-.03),(0,0,COLLO+.012)]+[(.0+.017*sin(a),0,ASTA+.002-.017*cos(a)) for a in np.linspace(0,1.45*pi,24)],.0028))
led=[scatola(s*LARGO-.0025,s*LARGO+.0025,-FONDO-.026,-FONDO-.020,.004,RIPIANO-.03) for s in(-1,1)]+[scatola(-LARGO,LARGO,-FONDO-.026,-FONDO-.020,z-.005,z) for z in(RIPIANO-.030,-.485)]
bianchi=[scatola(-LARGO+.05,LARGO-.05,-FONDO+.05,-FONDO+.07,CIMA-.012,CIMA-.004)]

# ---------- camera (un po' sopra la meta', si vedono i piani dei ripiani) e luci
D=5.;cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);coll.objects.link(co);sc.camera=co;H=Z1-Z0;ALT=.975
cam.sensor_fit='VERTICAL';cam.sensor_height=24;cam.lens=24*D/H;cam.shift_y=((Z0+Z1)/2-ALT)/H;co.location=(0,-D,ALT);co.rotation_euler=(pi/2,0,0)
WW=round(2*X1*DENS);HH=round(H*DENS);sc.render.resolution_x=WW;sc.render.resolution_y=HH;sc.render.film_transparent=True
def luce(pos,mira,lato,w):
    l=bpy.data.lights.new('l','AREA');l.size=lato;l.energy=w;o=bpy.data.objects.new('l',l);coll.objects.link(o);o.location=pos;o.rotation_euler=(Vector(mira)-Vector(pos)).to_track_quat('-Z','Y').to_euler();return o
luci=[luce((-.5,-1.3,2.0),(0,0,.2),.5,36),luce((1.3,-1.4,.7),(0,0,.2),.8,7)]
for l in luci:l.visible_glossy=False;l.visible_transmission=False        # niente riquadri riflessi sul vetro
sc.world=bpy.data.worlds.new('w');sc.world.use_nodes=True;sfondo=sc.world.node_tree.nodes['Background'];sfondo.inputs[0].default_value=(1,1,1,1);sfondo.inputs[1].default_value=.22
def mat(oo,f):
    m=bpy.data.materials.new('m');m.use_nodes=True;t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');t.links.new(f(t),o.inputs[0])
    for x in oo:x.data.materials.clear();x.data.materials.append(m)
def opaco(t):n=t.nodes.new('ShaderNodeBsdfDiffuse');n.inputs[0].default_value=(.5,.5,.5,1);return n.outputs[0]
def lucido(t):n=t.nodes.new('ShaderNodeBsdfAnisotropic');n.inputs[0].default_value=(1,1,1,1);n.inputs['Roughness'].default_value=.40;return n.outputs[0]
def dati(t):
    a=t.nodes.new('ShaderNodeAttribute');a.attribute_name='stesa';v=t.nodes.new('ShaderNodeVectorMath');v.operation='ADD';v.inputs[1].default_value=(.5,0,.1);t.links.new(a.outputs['Vector'],v.inputs[0])
    e=t.nodes.new('ShaderNodeEmission');t.links.new(v.outputs[0],e.inputs[0]);return e.outputs[0]
def emette(k):
    def f(t):n=t.nodes.new('ShaderNodeEmission');n.inputs[1].default_value=k;return n.outputs[0]
    return f
def metallo(t):n=t.nodes.new('ShaderNodeBsdfAnisotropic');n.inputs[0].default_value=(.75,.75,.75,1);n.inputs['Roughness'].default_value=.22;return n.outputs[0]
def laccato(t):
    n=t.nodes.new('ShaderNodeBsdfPrincipled');n.inputs['Base Color'].default_value=(.012,.013,.015,1);n.inputs['Roughness'].default_value=.38;return n.outputs[0]
def vetro(velo):
    """trasparente, con un velo e il riflesso di taglio; i fili delle lastre sono chiari"""
    def f(t):
        tr=t.nodes.new('ShaderNodeBsdfTransparent');gl=t.nodes.new('ShaderNodeBsdfAnisotropic');gl.inputs['Roughness'].default_value=.12;di=t.nodes.new('ShaderNodeBsdfDiffuse');di.inputs[0].default_value=(.8,.8,.8,1)
        fr=t.nodes.new('ShaderNodeFresnel');fr.inputs[0].default_value=1.45;a=t.nodes.new('ShaderNodeMixShader');t.links.new(fr.outputs[0],a.inputs[0]);t.links.new(tr.outputs[0],a.inputs[1]);t.links.new(gl.outputs[0],a.inputs[2])
        b=t.nodes.new('ShaderNodeMixShader');b.inputs[0].default_value=velo;t.links.new(a.outputs[0],b.inputs[1]);t.links.new(di.outputs[0],b.inputs[2]);return b.outputs[0]
    return f
sc.render.engine='CYCLES';cy=sc.cycles;cy.device='CPU';cy.transparent_max_bounces=16;sc.view_settings.view_transform='Raw';sc.render.image_settings.file_format='OPEN_EXR';sc.render.image_settings.color_depth='32'
def scatta(nome,spp,pulito):
    cy.samples=spp;cy.use_denoising=pulito;sc.render.filepath=f'{OUT}/{nome}.exr';bpy.ops.render.render(write_still=True)
    i=bpy.data.images.load(sc.render.filepath);a=np.empty(len(i.pixels),np.float32);i.pixels.foreach_get(a);w,h=i.size;return a.reshape(h,w,4)[::-1]
roba=[stoffa,*scarpe];casa=[*vetri,fondo_v,*metalli,*neri]
def mostra(*g):
    for o in[*roba,*casa,*led,*bianchi]:o.hide_render=not any(o in x for x in g)
for l in luci:l.visible_glossy=True
mostra(roba);mat(roba,opaco);A=scatta('opaco',SPP,True);mat(roba,lucido);G=scatta('lucido',SPP,True)
# il vetro: prima con le sue luci, poi coi soli LED
for l in luci:l.visible_glossy=False
mostra(casa,bianchi);mat(bianchi,emette(7.));mat(neri,laccato);mat(vetri,vetro(.045));mat([fondo_v],vetro(.035));mat(metalli,metallo);B=scatta('vetro',SPP,True)
mostra(casa,led);mat(led,emette(6.));sfondo.inputs[1].default_value=0
for l in luci:l.hide_render=True
E=scatta('led',SPP*2,True)
mostra(roba);cy.pixel_filter_type='BOX';cy.filter_width=.01;mat(roba,dati);M=scatta('dati',1,False)
print('render',round(time.time()-t0),'s',flush=True)

def allarga(strati,ok,giri):
    """i valori del bordo si allungano fuori dalla sagoma, o il filo antialias resterebbe senza colore"""
    for _ in range(giri):
        for d in((0,1),(0,-1),(1,0),(-1,0)):
            o2=np.roll(ok,d,(0,1));m=o2&~ok
            for x in strati:x[m]=np.roll(x,d,(0,1))[m]
            ok=ok|m
# ---------- la maglia: gli strati del Locker Room, ritagliati. Il cartamodello suo: x-.5 e y-.9 metri dal collo
leggi=lambda n:np.asarray(Image.open(f'images/locker/{n}-1.webp').convert('RGB')).astype(float)
b,c=leggi('strati'),leggi('mappa');W=b.shape[1];alto,basso,masc=c[:,:W],c[:,W:2*W],c[:,2*W:]
am=masc[...,0]/255;am[am<.03]=0;rr=np.where(am.max(1)>.3)[0];r0,r1=rr[0]-4,rr[-1]+5
parte=alto[...,2]/255;pm=np.where(parte>.9,4,np.where(parte>.6,3,0))
um=((alto[...,0]*256+basso[...,0])/65535);vm=((alto[...,1]*256+basso[...,1])/65535)
lm=(np.clip((b[...,0]/255)**2*3/1.36,0,None)**1.25)
um,vm,pm,am,lm=(x[r0:r1].copy() for x in(um,vm,pm,am,lm));allarga([um,vm,pm],pm>0,6);allarga([lm],am>.6,4)
# ---------- il resto: x+.5 e metri dalla cima; i codici sono due per pezzo (dispari = l'interno)
a=np.clip(A[...,3],0,1).copy();k=np.maximum(a,.02);l=A[...,0]/.5/k;g=G[...,0]/k;pieno=M[...,3]>.5
u=np.clip(M[...,0],0,1).copy();v=np.clip(M[...,2]-.1,0,1).copy();q=np.where(pieno,np.round(M[...,1]*2),0).astype(int);allarga([u,v,q],pieno,6);allarga([l,g],a>.6,6)
q[a<=0]=0
l*=np.percentile(lm[am>.9],70)/np.percentile(l[a>.9],80)
# la maglia sta davanti: un'ombra morbida sotto l'orlo, poi la si posa
y0=round((Z1-MAGLIA)*DENS)-am.shape[0];x0=(WW-W)//2;f=(slice(y0,y0+am.shape[0]),slice(x0,x0+W))
sotto=np.arange(HH)-(y0+am.shape[0]);l*=(1-.45*np.exp(-np.clip(sotto,0,None)/22.))[:,None]
for x,y in((u,um),(v,vm),(q,pm)):x[f]=np.where(pm>0,y,x[f])
l[f]=np.where(am>0,lm,l[f]);g[f]=np.where(am>0,0,g[f]);a[f]=np.maximum(am,a[f]*(1-am))
b8=lambda x:np.clip(np.round(x*255),0,255).astype(np.uint8)
Image.fromarray(np.dstack([b8((np.clip(l,0,None)/3)**.5),b8((np.clip(g,0,None)/6)**.5),b8(a)])).save(f'{OUT}/luce.webp',quality=90,method=6)
UU,VV=(np.round(np.clip(x,0,1)*65535).astype(int)*(q>0) for x in(u,v));z=np.zeros_like(UU)
Image.fromarray(np.hstack([np.dstack([UU>>8,VV>>8,(q*30).astype(int)]),np.dstack([UU&240,VV&240,z])]).astype(np.uint8)).save(f'{OUT}/mappa.webp',lossless=True,quality=100,method=6)
V3=np.dstack([b8((np.clip(B[...,0],0,2)/2)**.5),b8((np.clip(E[...,0],0,4)/4)**.5),b8(np.clip(B[...,3],0,1))]);Image.fromarray(V3).save(f'{OUT}/vetro.webp',quality=90,method=6)
p=(B[...,0]+E[...,0])*(1-a)+np.clip(l/2.2,0,1)*a+.06*(1-B[...,3])*(1-a);Image.fromarray(b8(np.clip(p,0,1)**(1/2.2))).save(f'{OUT}/vedi.png')
print('fatto',round(time.time()-t0),'s, misura',WW,HH)
