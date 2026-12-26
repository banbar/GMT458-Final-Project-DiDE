CREATE TABLE IF NOT EXISTS public.review_photos (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event_id INTEGER NOT NULL
        REFERENCES public.event(event_id)
        ON DELETE CASCADE,
    after_photo_url TEXT NOT NULL,
    uploaded_by INTEGER REFERENCES public.users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS review_photos_event_idx
ON public.review_photos(event_id);
