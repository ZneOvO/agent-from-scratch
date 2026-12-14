from pathlib import Path
from PIL import Image,ImageDraw
import json, os
root=Path('docs/work-products/canvas-onboarding-refinement')/os.environ.get('TUTORIAL_EVIDENCE_NODE','n03');out=root/'contact-sheets';out.mkdir(exist_ok=True)
report=json.loads((root/'page-render-verification.json').read_text()) if (root/'page-render-verification.json').exists() else {'pages':[]}
for offset in range(0,len(report['pages']),12):
 batch=report['pages'][offset:offset+12];sheet=Image.new('RGB',(1440,328*((len(batch)+2)//3)),'#edeade');draw=ImageDraw.Draw(sheet)
 for i,row in enumerate(batch):
  im=Image.open(root/'rendered-pages'/f"{row['id']}-1440.png").convert('RGB').resize((480,300));x=i%3*480;y=i//3*328;sheet.paste(im,(x,y));draw.text((x+8,y+305),row['id'],fill='#253b42')
 sheet.save(out/f'pages-{offset//12+1}.jpg',quality=94)
for clip in ['l1-intro-components','l1-connection-fields','l2-history-action','l3-result-details','l4-layers','l5-create-ab']:
 playback=json.loads((root/'playback'/'verification.json').read_text());entry=next((r for r in playback['results'] if r['page']==clip),None)
 files=[root/'playback'/f"{clip}-{shot['index']}.png" for shot in entry['shots']] if entry else []
 if not files:continue
 sheet=Image.new('RGB',(1440,330*((len(files)+1)//2)),'#edeade');draw=ImageDraw.Draw(sheet)
 for i,p in enumerate(files):
  im=Image.open(p).convert('RGB').resize((720,300));x=i%2*720;y=i//2*330;sheet.paste(im,(x,y));draw.text((x+10,y+306),p.stem,fill='#253b42')
 sheet.save(out/f'video-{clip}.jpg',quality=94)
print('contact sheets written')
