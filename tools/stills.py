from t import *
import os
C=['haldi','rani','neem','monsoon','madder','indigo','salt','kohl']
with sync_playwright() as p:
    b=p.chromium.launch(args=ARGS);g=b.new_page(viewport=dict(width=620,height=900));g.goto(URL+'test.html');g.wait_for_function('window.ready',timeout=60000)
    LINE=dict(haldi=('male','polo'),rani=('female','round'),neem=('male','round'),monsoon=('female','polo'),madder=('male','polo'),indigo=('female','round'),salt=('male','round'),kohl=('female','polo'));tot=0
    for c in C:
        for s in('male','female'):
            for k in('polo','round'):
                for back in((0,1) if LINE[c]==(s,k) else (0,)):
                    v={**D,'a':c,'b':c,'polo':int(k=='polo'),'swap':int(s=='female'),'az':3.45 if back else .32,'y':1.30 if s=='male' else 1.20,'d':3.55 if s=='male' else 3.35}
                    d=g.evaluate("([v,p])=>{shot(v,p,'none');const c=document.querySelector('canvas'),o=document.createElement('canvas');o.width=620;o.height=900;const x=o.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(c,0,0,620,900);return o.toDataURL('image/webp',.84)}",[v,.08])
                    import base64;r=base64.b64decode(d.split(',')[1]);tot+=len(r);open(f"site/assets/stills/{s}-{k}-{c}{'-back' if back else ''}.webp",'wb').write(r)
    print('stills MB',tot/1e6);b.close()
