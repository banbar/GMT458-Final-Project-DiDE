import json,math,collections,sys
source,near=[json.load(open(f,encoding='utf8')) for f in sys.argv[1:3]]
assert 'remark' not in source and 'remark' not in near
def distance(p,obj):
 def xy(q):return ((q['lon']-p['lon'])*111320*math.cos(math.radians(p['lat'])),(q['lat']-p['lat'])*111120)
 if obj['type']=='node':return math.hypot(*xy(obj))
 if 'members' in obj:return min((distance(p,m) for m in obj['members'] if m.get('geometry')),default=1e9)
 pts=list(map(xy,obj['geometry']))
 d=1e9;inside=False
 for (x,y),(a,b) in zip(pts,pts[1:]):
  u,v=a-x,b-y
  k=min(1,max(0,-(x*u+y*v)/(u*u+v*v or 1)))
  d=min(d,math.hypot(x+k*u,y+k*v))
  if (y>0)!=(b>0) and x-y*u/v>0:inside=not inside
 return 0 if inside and pts[0]==pts[-1] else d
rows=[]
for f in source['elements']:
 t=f['tags'];p=f.get('center',f)
 wc=t.get('amenity')=='toilets'
 if not wc and not(t.get('amenity')=='place_of_worship' and t.get('religion')=='muslim' and t.get('toilets')=='yes'):continue
 if t.get('access','yes')!='yes' or t.get('locked')=='yes' or t.get('toilets:access','yes')!='yes':continue
 r={'osm':f['type']+'/'+str(f['id']),'kind':'wc' if wc else 'mosque','access':t.get('access' if wc else 'toilets:access','unknown'),'near':[]}
 for key in ['name','fee','wheelchair','opening_hours']:
  if key in t and (wc or key=='name'):r[key]=t[key]
 if wc:
  for obj in near['elements']:
   tags=obj['tags'];kind='park' if tags.get('leisure')=='park' else 'fuel' if tags.get('amenity')=='fuel' else 'mosque'
   if distance(p,obj)<=120 and kind not in r['near']:r['near'].append(kind)
 rows.append(dict(type='Feature',properties=r,geometry=dict(type='Point',coordinates=[p['lon'],p['lat']])))
print(len(rows),collections.Counter(r['properties']['access'] for r in rows),collections.Counter(c for r in rows for c in r['properties']['near']))
json.dump(dict(type='FeatureCollection',name='Ankara WC',source='© OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright',as_of=source['osm3s']['timestamp_osm_base'],features=rows),open(sys.argv[3],'w',encoding='utf8'),ensure_ascii=False,indent=1)
