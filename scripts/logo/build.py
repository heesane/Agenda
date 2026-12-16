"""assets/logo 의 SVG 를 만든다. 글자는 Pretendard Bold 를 윤곽선으로 바꿔 넣어 글꼴 없이도 같게 보인다.

pip install fonttools brotli
python3 scripts/logo/build.py && node scripts/logo/png.mjs
"""
import shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
f=TTFont(ROOT/'src/fonts/PretendardVariable.woff2')
f=instantiateVariableFont(f,{'wght':700})
gs=f.getGlyphSet(); cmap=f.getBestCmap(); upm=f['head'].unitsPerEm
out={}
for text in ('나날','Nanal'):
    x=0; pen=SVGPathPen(gs); bp=BoundsPen(gs)
    for ch in text:
        g=cmap[ord(ch)]
        t=TransformPen(pen,(1,0,0,-1,x,0)); gs[g].draw(t)
        tb=TransformPen(bp,(1,0,0,-1,x,0)); gs[g].draw(tb)
        x+=gs[g].width
    out[text]={'d':pen.getCommands(),'adv':x,'bounds':bp.bounds,'upm':upm}
G=out
OUT=ROOT/'assets/logo'; OUT.mkdir(parents=True,exist_ok=True)
INK='#2d2925'; PAPER='#faf6f1'
def mark(line):
    # 앱 아이콘(src/app/icon.svg)과 같은 좌표. 해 x120~392, 위 204, 지평선 y340
    return f'''<path d="M120 340a136 136 0 0 1 272 0z" fill="#f0956a"/>
<ellipse cx="186" cy="310" rx="22" ry="13" fill="#f4b6a0"/><ellipse cx="326" cy="310" rx="22" ry="13" fill="#f4b6a0"/>
<ellipse cx="208" cy="272" rx="14" ry="19" fill="#2d2925"/><ellipse cx="304" cy="272" rx="14" ry="19" fill="#2d2925"/>
<circle cx="213" cy="265" r="5" fill="#fff"/><circle cx="309" cy="265" r="5" fill="#fff"/>
<path d="M86 340h340" stroke="{line}" stroke-width="22" stroke-linecap="round"/>'''
MX0,MY0,MX1,MY1=75,204,437,351   # 마크 실제 범위(선 끝 둥근 부분 포함)
def word(text,h,x,cy,fill):
    g=G[text]; x0,y0,x1,y1=g['bounds']; s=h/(y1-y0)
    tx=x-x0*s; ty=cy-(y0+y1)/2*s
    return f'<path transform="translate({tx:.2f} {ty:.2f}) scale({s:.5f})" fill="{fill}" d="{g["d"]}"/>', (x1-x0)*s
def svg(w,h,vb,body,title):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="{w}" height="{h}" role="img" aria-label="{title}"><title>{title}</title>\n{body}\n</svg>\n'
files={}
for theme,ink in (('',INK),('-dark',PAPER)):
    pad=24
    W=MX1-MX0+pad*2; H=MY1-MY0+pad*2
    files[f'nari-mark{theme}.svg']=svg(W,H,f'{MX0-pad} {MY0-pad} {W} {H}',mark(ink),'나리')
    for lang,text,th in (('ko','나날',112),('en','Nanal',96)):
        title='나날' if lang=='ko' else 'Nanal'
        # 오른쪽: 마크 세로 가운데에 글자 가운데를 맞춘다
        gap=44; cy=MY1-th/2  # 글자 아래를 지평선 아래와 맞춘다
        p,tw=word(text,th,MX1+gap,cy,ink)
        x0=MX0-pad; x1=MX1+gap+tw+pad
        files[f'nanal-{lang}-horizontal{theme}.svg']=svg(round(x1-x0),H,f'{x0} {MY0-pad} {x1-x0:.1f} {H}',mark(ink)+'\n'+p,title)
        # 아래: 마크 아래 가운데
        vth=th*0.78; gap2=40
        g=G[text]; bx0,by0,bx1,by1=g['bounds']; s=vth/(by1-by0); tw2=(bx1-bx0)*s
        cx=(MX0+MX1)/2
        p2,_=word(text,vth,cx-tw2/2,MY1+gap2+vth/2,ink)
        left=min(MX0,cx-tw2/2)-pad; right=max(MX1,cx+tw2/2)+pad
        top=MY0-pad; bot=MY1+gap2+vth+pad
        files[f'nanal-{lang}-vertical{theme}.svg']=svg(round(right-left),round(bot-top),f'{left:.1f} {top} {right-left:.1f} {bot-top:.1f}',mark(ink)+'\n'+p2,title)
for k,v in files.items(): open(f'{OUT}/{k}','w').write(v)
# 배경 있는 앱 아이콘 원본도 같이 둔다
shutil.copy(ROOT/'src/app/icon.svg',OUT/'nari-icon.svg')
print('\n'.join(sorted(p.name for p in OUT.glob('*.svg'))))
