"""Fully extract the same ZIP twice and verify every member against its manifest."""
import hashlib,json,sys,zipfile
from pathlib import Path
archive=Path(sys.argv[1]).resolve()
manifest=json.loads(Path(str(archive)+'.manifest.json').read_text(encoding='utf-8'))
base=Path.home()/'AppData/Local/AgentLearning-g01-portable'
suffix=sys.argv[2] if len(sys.argv)>2 else ''
if suffix and not suffix.replace('-','').isalnum():raise RuntimeError('Unsafe suffix')
roots=[base/('extract-a'+suffix),base/('extract-b'+suffix)]
report={'zip':str(archive),'sha256':hashlib.sha256(archive.read_bytes()).hexdigest(),'files':len(manifest),'extractions':[]}
for root in roots:
    root.mkdir(parents=True,exist_ok=False)
    with zipfile.ZipFile(archive) as z:
        for member in z.infolist():
            target=(root/member.filename).resolve()
            if not target.is_relative_to(root.resolve()):raise RuntimeError('Unsafe ZIP member')
        z.extractall(root)
    bundle=root/archive.stem
    for item in manifest:
        path=bundle/item['path']
        if path.stat().st_size!=item['bytes'] or hashlib.sha256(path.read_bytes()).hexdigest()!=item['sha256']:raise RuntimeError('Extracted member mismatch: '+item['path'])
    report['extractions'].append({'bundle':str(bundle),'verifiedFiles':len(manifest),'actualFiles':sum(1 for p in bundle.rglob('*') if p.is_file())})
    print(json.dumps(report['extractions'][-1]),flush=True)
Path('docs/work-products/first-four-canvas-experience/g01/extractions'+suffix+'.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
