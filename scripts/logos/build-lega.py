"""Il logo della lega, in images/lega/.
  stemma.svg  quattro quarti coi loghi delle squadre, la T al centro e il nastro: quello della Hall of champions
  scudo.svg   lo scudo alla NFL, con la T al posto della L
  scudo-tfl.svg  lo stesso, con TFL
I colori dei quarti vengono da TEAM_PALETTE, i loghi da `Team Logo/`: va rilanciato se cambiano.
uso: python3 scripts/logos/build-lega.py   (serve fonttools; il sito usa stemma.webp, 1024 px, fatto da stemma.svg che pesa cinque volte tanto)"""
import os,re,math
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
Q=os.path.dirname(os.path.abspath(__file__));SITO=os.path.join(Q,'..','..');OUT=os.path.join(SITO,'images','lega');FONT=os.path.join(SITO,'scripts','anelli','font')
os.makedirs(OUT,exist_ok=True)
js=open(os.path.join(SITO,'js','data','team-config.js')).read()
PAL={k:dict(re.findall(r"(\w+): '(#\w+)'",v)) for k,v in re.findall(r"^    (capi|lasers|oscurus|sommo): \{ (identity.*?) \}",js,re.M)}
SCALA={k:float(v) for k,v in re.findall(r"^    (\w+): ([\d.]+),",js[js.index('TEAM_LOGO_SCALE = {'):],re.M)[:4]}
ORO,NERO,PANNA='#d9b45b','#0c0d10','#f6ecd2'

def scritta(t,font,x0,x1,piega,tr=0,**attr):
    """Il testo come contorni, largo da x0 a x1; `piega(x, v)`: dove va un punto a quota v (0 base, 1 altezza maiuscole)."""
    f=TTFont(f'{FONT}/{font}.ttf');gs=f.getGlyphSet();cm=f.getBestCmap();alt=f['OS/2'].sCapHeight;x=0;P=[]
    for c in t:
        p=DecomposingRecordingPen(gs);gs[cm[ord(c)]].draw(p);cur=[];ora=None
        def punto(q):cur.append((x+q[0],q[1]/alt))
        for op,a in p.value:
            if op=='moveTo':cur=[];punto(a[0]);ora=a[0]
            elif op=='lineTo':
                for i in range(1,9):punto([ora[j]+(a[0][j]-ora[j])*i/8 for j in(0,1)])
                ora=a[0]
            elif op=='qCurveTo':
                pts=list(a)
                for i in range(len(pts)-1):
                    c0=pts[i];e=pts[i+1] if i==len(pts)-2 else ((pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2)
                    for s in range(1,7):
                        k=s/6;punto([(1-k)**2*ora[j]+2*k*(1-k)*c0[j]+k*k*e[j] for j in(0,1)])
                    ora=e
            elif op=='curveTo':
                for s in range(1,9):
                    k=s/8;punto([(1-k)**3*ora[j]+3*k*(1-k)**2*a[0][j]+3*k*k*(1-k)*a[1][j]+k**3*a[2][j] for j in(0,1)])
                ora=a[2]
            elif op=='closePath':P.append(cur)
        x+=f['hmtx'][cm[ord(c)]][0]+tr
    a=min(q[0] for c in P for q in c);b=max(q[0] for c in P for q in c)
    d=''.join('M'+'L'.join('%.1f %.1f'%piega(x0+(q[0]-a)/(b-a)*(x1-x0),q[1]) for q in c)+'Z' for c in P)
    return f'<path d="{d}" '+' '.join(f'{k.replace("_","-")}="{v}"' for k,v in attr.items())+'/>'

def squadra(k,cx,cy,lato):
    s=open(os.path.join(SITO,'Team Logo',f'team_{k}.svg')).read();N=float(re.search(r'viewBox="0 0 (\d+)',s)[1]);b=s[s.index('>')+1:s.rindex('</svg>')]
    primo=re.search(r'<g id="[^"]*"[^>]*>(.*?)</g>',b,re.S)[1]          # il primo strato e' la sagoma: fa da orlo chiaro
    b=re.sub(r' id="[^"]*"','',b);z=lato*SCALA[k]/N;o=9/z
    return f'<g transform="translate({cx-N*z/2:.1f} {cy-N*z/2:.1f}) scale({z:.5f})"><g fill="{PANNA}" stroke="{PANNA}" stroke-width="{o:.0f}" stroke-linejoin="round">{primo}</g>{b}</g>'
def salva(n,b,vb):open(f'{OUT}/{n}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="1024" height="1024">{b}</svg>\n')

# ---------- lo stemma
D='M512 62C462 112 392 126 322 112C268 101 222 78 178 48C176 108 142 154 88 178C112 262 116 352 112 446C108 640 262 792 512 892C762 792 916 640 912 446C908 352 912 262 936 178C882 154 848 108 846 48C802 78 756 101 702 112C632 126 562 112 512 62Z'
Y=452
quarti=[('oscurus',0,0),('lasers',1,0),('sommo',0,1),('capi',1,1)]
dentro=''.join(f'<radialGradient id="g{k}" cx="{.5+.12*(1-2*c)}" cy=".5" r=".75"><stop offset="0" stop-color="{PAL[k]["identity"]}"/><stop offset="1" stop-color="{PAL[k]["ink"]}"/></radialGradient>' for k,c,r in quarti)
fondi=''.join(f'<rect x="{512*c}" y="{Y*r}" width="512" height="{Y if not r else 572}" fill="url(#g{k})"/>' for k,c,r in quarti)
righe=''.join(f'<path d="M{x} 0V1024" stroke="#fff" stroke-width="2" opacity=".07"/>' for x in range(12,1024,20))
posto={'oscurus':(292,276),'lasers':(728,276),'sommo':(312,626),'capi':(706,630)}
arco=lambda x:46*((x-512)/400)**2                      # il nastro sorride: ai lati sale
NY=914
def nastro(x0,x1,h,dy=0):
    n=24;su=[(x0+(x1-x0)*i/n) for i in range(n+1)]
    return 'M'+'L'.join(f'{x:.1f} {NY-h/2-arco(x)+dy:.1f}' for x in su)+'L'+'L'.join(f'{x:.1f} {NY+h/2-arco(x)+dy:.1f}' for x in su[::-1])+'Z'
code=''.join(f'<g transform="{t}"><path d="M176 888L52 846L92 906L40 954L214 1002L214 900Z" fill="#c9b27a" stroke="{NERO}" stroke-width="12" stroke-linejoin="round"/><path d="M214 1002L160 940V880L214 900Z" fill="#7d6632" stroke="{NERO}" stroke-width="8" stroke-linejoin="round"/></g>' for t in('','translate(1024 0) scale(-1 1)'))
B=f'''<defs><clipPath id="s"><path d="{D}"/></clipPath>{dentro}<linearGradient id="oro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e2a4"/><stop offset=".45" stop-color="{ORO}"/><stop offset="1" stop-color="#8f6b22"/></linearGradient></defs>
<path d="{D}" fill="{NERO}" stroke="{NERO}" stroke-width="64" stroke-linejoin="round"/><path d="{D}" fill="none" stroke="url(#oro)" stroke-width="40" stroke-linejoin="round"/>
<g clip-path="url(#s)">{fondi}{righe}<path d="M512 0V1024M0 {Y}H1024" stroke="{NERO}" stroke-width="26"/><path d="M512 0V1024M0 {Y}H1024" stroke="url(#oro)" stroke-width="0"/><path d="M0 {Y-.01}H1024V{Y+.01}H0Z" stroke="{ORO}" stroke-width="12"/><path d="M511.9 0H512.1V1024H511.9Z" stroke="{ORO}" stroke-width="12"/></g>
<path d="{D}" fill="none" stroke="{NERO}" stroke-width="10" stroke-linejoin="round"/>
{''.join(squadra(k,*posto[k],{'oscurus':530,'lasers':510,'sommo':520,'capi':450}[k]) for k,_,_ in quarti)}'''
C='M512 338C486 356 456 362 424 356C426 400 420 440 424 470C430 520 468 552 512 576C556 552 594 520 600 470C604 440 598 400 600 356C568 362 538 356 512 338Z'
B+=f'<path d="{C}" fill="{NERO}" stroke="{NERO}" stroke-width="42" stroke-linejoin="round"/><path d="{C}" fill="{NERO}" stroke="url(#oro)" stroke-width="16" stroke-linejoin="round"/>'
B+=scritta('T','Cinzel900',454,570,lambda x,v:(x,514-v*122),fill='url(#oro)')
B+=code+f'<path d="{nastro(150,874,104)}" fill="{PANNA}" stroke="{NERO}" stroke-width="14" stroke-linejoin="round"/>'
B+=scritta('TOPINA LEAGUE','Cinzel900',206,818,lambda x,v:(x,NY+27-arco(x)-v*54),tr=60,fill=NERO)
salva('stemma',B,'0 -6 1024 1034')

# ---------- lo scudo alla NFL: quattro stelle, una per squadra
BLU,ROSSO='#0b2a5b','#d1122b'
SD='M512 60C452 118 366 128 300 104C262 90 236 74 214 56C196 108 158 144 104 158C132 220 142 290 142 368V640C142 800 330 838 512 968C694 838 882 800 882 640V368C882 290 892 220 920 158C866 144 828 108 810 56C788 74 762 90 724 104C658 128 572 118 512 60Z'
def stella(cx,cy,r):return 'M'+'L'.join(f'{cx+math.sin(i*math.pi/5)*(r if i%2==0 else r*.4):.1f} {cy-math.cos(i*math.pi/5)*(r if i%2==0 else r*.4):.1f}' for i in range(10))+'Z'
palla=f'<g transform="translate(512 268) rotate(-62)"><path d="M-128 0C-84 -58 -40 -74 0 -74S84 -58 128 0C84 58 40 74 0 74S-84 58 -128 0Z" fill="#fff"/><path d="M-78 -46C-62 -18 -62 18 -78 46M78 -46C62 -18 62 18 78 46" stroke="{BLU}" stroke-width="13" fill="none"/><path d="M-42 0H42M-30 -17V17M-10 -17V17M10 -17V17M30 -17V17" stroke="{BLU}" stroke-width="10" stroke-linecap="round"/></g>'
fondo=lambda x:640+268*(1-min(1,abs(x-512)/372)**1.5)*.93-22     # dove finiscono le lettere: seguono la punta dello scudo
for nome,t in(('scudo','NFT'),('scudo-tfl','TFL')):
    lettere=''.join(scritta(c,'Graduate',196+i*220,196+i*220+192,lambda x,v:(x,fondo(x)-v*(fondo(x)-462)),fill=ROSSO,stroke=ROSSO,stroke_width=12,stroke_linejoin='miter') for i,c in enumerate(t))
    salva(nome,f'''<defs><clipPath id="s"><path d="{SD}"/></clipPath></defs><path d="{SD}" fill="#fff" stroke="#fff" stroke-width="58" stroke-linejoin="round"/><path d="{SD}" fill="{BLU}" stroke="{BLU}" stroke-width="30" stroke-linejoin="round"/>
<path d="{SD}" fill="#fff"/><g clip-path="url(#s)"><path d="M0 0H1024V420H0Z" fill="{BLU}"/></g>{palla}<path d="{stella(244,216,50)}{stella(244,338,50)}{stella(780,216,50)}{stella(780,338,50)}" fill="#fff"/>{lettere}''','0 0 1024 1024')
