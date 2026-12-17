ALTER TABLE public.links ADD COLUMN IF NOT EXISTS deletion_token_hash text;
