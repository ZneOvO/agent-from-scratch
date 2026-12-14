"""Lossless-in-meaning camera crop of original CDP frames; never reconstructs UI."""
from pathlib import Path
from PIL import Image
import json,sys
source=Path(sys.argv[1]);capture=json.loads(source.read_text(encoding='utf-8'))
frames=[];out=source.parent/'focused';out.mkdir(exist_ok=True)
for i,frame in enumerate(capture['frames']):
 x=frame['camera']['x'];y=frame['camera']['y'];dest=out/f'frame-{i:05d}.jpg'
 with Image.open(frame['file']) as im: im.crop((x,y,x+640,y+360)).save(dest,quality=96,subsampling=0)
 frames.append({**frame,'file':str(dest)})
(source.parent/'focused.json').write_text(json.dumps(frames),encoding='utf-8')
