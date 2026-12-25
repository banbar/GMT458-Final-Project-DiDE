-- Optional demo. Run once in the SQL editor. Requires the DiDe schema and PostGIS.
BEGIN;
SET LOCAL search_path = public, extensions;
CREATE SCHEMA dide_map_demo;
REVOKE ALL ON SCHEMA dide_map_demo FROM PUBLIC;
CREATE TABLE dide_map_demo.items (kind text, id integer, label text, PRIMARY KEY(kind,id));

DO $demo$
DECLARE
  ids integer[] := '{}';
  uid integer; eid integer; tid integer; aid integer;
  lat float8; lng float8; stamp timestamptz; voted timestamptz;
  author integer; label text; pw text;
  anchor_day date := (now() AT TIME ZONE 'Europe/Istanbul')::date;
BEGIN
  SELECT event_type_id INTO STRICT tid FROM public.event_type
    WHERE active AND "public_" AND is_point AND NOT COALESCE(time_dependent,false)
    ORDER BY event_type_id LIMIT 1;
  FOR n IN 1..12 LOOP
    label := 'demo_' || substr(md5(gen_random_uuid()::text),1,9);
    pw := 'Aa!' || gen_random_uuid()::text;
    PERFORM set_config('app.password_plain',pw,true);
    INSERT INTO public.users(username,role,password_hash,registration_date)
      VALUES (label,'user',crypt(pw,gen_salt('bf',10)),now()-interval '100 days') RETURNING id INTO uid;
    ids := array_append(ids,uid);
    INSERT INTO dide_map_demo.items VALUES ('user',uid,label);
  END LOOP;
  -- The first four records are from Saturday. Their votes fall on Sunday (same ISO week).
  FOR n IN 1..180 LOOP
    author := 1 + floor(random()*12)::int;
    lat := 39.93 + (random() - 0.5)*0.18;
    lng := 32.82 + (random() - 0.5)*0.38;
    stamp := CASE WHEN n <= 4 THEN
      (anchor_day - extract(isodow FROM anchor_day)::int - 8 + time '15:00') AT TIME ZONE 'Europe/Istanbul'
      WHEN n <= 12 THEN now() - random() * (now() - (anchor_day::timestamp AT TIME ZONE 'Europe/Istanbul'))
      ELSE now() - random()*interval '90 days' END;
    label := '[DEMO] Ankara ' || n;
    INSERT INTO public.event(latitude,longitude,geom,event_type,description,created_by_id,
        created_by_name,created_by_role_name,created_at)
      SELECT lat,lng,ST_SetSRID(ST_MakePoint(lng,lat),4326),tid,label,id,username,'user',stamp
      FROM public.users WHERE id=ids[author] RETURNING event_id INTO eid;
    INSERT INTO dide_map_demo.items VALUES ('event',eid,label);
    FOR k IN 1..(CASE WHEN n <= 4 THEN 1 ELSE floor(random()*4)::int END) LOOP
      voted := CASE WHEN n <= 4 THEN stamp+interval '24 hours'
                     ELSE stamp+random()*least(interval '48 hours',now()-stamp) END;
      INSERT INTO public.agrees(event_id,agreed_user_id,agree_date)
        VALUES(eid,ids[(author+k-1)%12+1],voted) RETURNING agree_id INTO aid;
      INSERT INTO dide_map_demo.items VALUES ('vote',aid,NULL);
    END LOOP;
  END LOOP;
  UPDATE public.event e SET num_agrees=a.cnt,last_agreed_date=a.latest
    FROM (SELECT event_id,count(*) cnt,max(agree_date) latest FROM public.agrees
          WHERE agreed_user_id=ANY(ids) GROUP BY event_id) a WHERE a.event_id=e.event_id;
  WITH stats AS (
    SELECT created_by_id uid,count(*) cnt,sum(num_agrees) received,
      count(*)+2*sum(num_agrees)+(SELECT count(*) FROM public.agrees WHERE agreed_user_id=e.created_by_id) score
    FROM public.event e WHERE created_by_id=ANY(ids) GROUP BY created_by_id
  )
  UPDATE public.users u SET num_events=cnt,agreed_point=received,posts_point=score,current_point=score
    FROM stats WHERE u.id=stats.uid;
END $demo$;
SELECT kind,count(*) FROM dide_map_demo.items GROUP BY kind;
COMMIT;
