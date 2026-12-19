-- Gives every 7th synthetic LOADTEST event a photo, so the map filter
-- "with photo only" (?media=photo) can be tested. The photo is a placeholder that
-- is clearly marked as test data (public/uploads/loadtest_sample.jpg).
-- Only rows with description 'LOADTEST' are changed; run it again to undo with the
-- second statement below.
--   docker exec -i dide-db psql -U postgres -d dide_db < performance/add_test_photos.sql
-- (7 and the 5 event types of distribute_event_types.sql have no common divisor,
--  so the photos are spread over all types)
UPDATE public.event SET photo_urls = '[]' WHERE description = 'LOADTEST';
UPDATE public.event
   SET photo_urls = '["/uploads/loadtest_sample.jpg"]'
 WHERE description = 'LOADTEST' AND event_id % 7 = 0;

-- To remove the test photos again:
--   UPDATE public.event SET photo_urls = '[]' WHERE description = 'LOADTEST';

SELECT count(*) FILTER (WHERE photo_urls <> '[]') AS loadtest_events_with_photo,
       count(*)                                    AS loadtest_events
  FROM public.event WHERE description = 'LOADTEST';
