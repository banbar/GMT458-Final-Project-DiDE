"""Run from the fork root after copying the kit. Guard against upstream drift."""
from pathlib import Path
p=Path('index.js')
s=p.read_text(encoding='utf-8')
old="""      if (!f.geometry || f.geometry.type !== 'Point' || !Array.isArray(f.geometry.coordinates)) {
        skipped++;
        continue;
      }
      const [lng, lat] = f.geometry.coordinates;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) { skipped++; continue; }"""
new="""      if (validateImportPoint(f)) { skipped++; continue; }
      const [lng, lat] = f.geometry.coordinates;"""
imp="const { validatePoint: validateImportPoint } = require('./public/point-quality/validator.js');"
anchor="const app = express();"
if imp in s and new in s:
    print('Already applied.')
elif s.count(old)!=1 or s.count(anchor)!=1 or imp in s:
    raise SystemExit('Upstream changed: no edits made. Review import route manually.')
else:
    s=s.replace(old,new,1).replace(anchor,imp+'\n'+anchor,1)
    p.write_text(s,encoding='utf-8')
    print('Applied import guard; existing adminOnly and database logic retained.')
r=Path('README.md')
report=Path('POINT_QUALITY_REPORT.md').read_text(encoding='utf-8')
marker='<!-- DIDE-POINT-QUALITY-REPORT -->'
if marker not in r.read_text(encoding='utf-8'):
    r.write_text(marker+'\n'+report+'\n\n---\n\n## Original upstream documentation\n\n'+r.read_text(encoding='utf-8'),encoding='utf-8')
