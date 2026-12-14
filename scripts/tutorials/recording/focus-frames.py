"""Crop genuine renderer frames to the measured camera regions, preserving aspect ratio. Never redraws UI."""
import json,sys
from pathlib import Path
from PIL import Image
source=Path(sys.argv[1]);capture=json.loads(source.read_text(encoding='utf-8'))
dest=source.parent/'focused';dest.mkdir(exist_ok=True)
rows=[];size=tuple(capture['encodedSize'])
for i,frame in enumerate(capture['frames']):
    if frame.get('cameraTransition'): continue
    c=frame['camera'];path=dest/f'frame-{i:05d}.jpg'
    with Image.open(frame['file']) as im:
        im.crop((c['x'],c['y'],c['x']+c['width'],c['y']+c['height'])).resize(size,Image.Resampling.LANCZOS).save(path,quality=97,subsampling=0)
    rows.append({**frame,'file':str(path)})
(source.parent/'focused.json').write_text(json.dumps(rows),encoding='utf-8')
print(json.dumps({'frames':len(rows),'encodedSize':size}))
