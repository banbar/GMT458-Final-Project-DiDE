-- Synthetic sample for the disposable Beytepe demo, not field observations.
INSERT INTO public.event_type(event_type_name,event_type_name_translations,public_)
VALUES ('Çöp Birikimi','Waste accumulation',true),('Su Sızıntısı','Water leak',true),('Hasarlı Yol','Road damage',true);
WITH offsets AS (
 SELECT (k+1)*25+(i+2)*5+j+3 AS n, k*150+i*10 AS dx, j*10 AS dy
 FROM generate_series(-1,1) k CROSS JOIN generate_series(-2,2) i CROSS JOIN generate_series(-2,2) j
 UNION ALL SELECT 75+i,(i-2)*200,200 FROM generate_series(1,3) i
 UNION ALL SELECT 78+i,(i-2)*200,-200 FROM generate_series(1,3) i
), pts AS (
 SELECT n, ST_Transform(ST_Translate(ST_Transform(ST_SetSRID(ST_MakePoint(32.7349,39.8681),4326),32636),dx,dy),4326) p FROM offsets
)
INSERT INTO public.event(latitude,longitude,geom,event_type,description,created_by_name,created_by_role_name,active,created_at)
SELECT ST_Y(p),ST_X(p),p,1+((n-1)%3),'[Docker demo] '||n,'Beytepe demo','user',true,
 now() - (CASE WHEN n=38 THEN 0 ELSE n%21 END)*interval '1 day' FROM pts ORDER BY n;
