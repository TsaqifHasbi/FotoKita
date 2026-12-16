-- FotoKita Tahap 2: Async LDR Draft Mode schema and private storage

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Users can read own profile'
  ) THEN
    CREATE POLICY "Users can read own profile"
      ON public.profiles FOR SELECT
      TO authenticated
      USING ((SELECT auth.uid()) = id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.ldr_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  share_token VARCHAR(21) NOT NULL UNIQUE
    CONSTRAINT chk_ldr_share_token_len CHECK (char_length(share_token) = 21),
  pin_hash TEXT NULL,
  creator_user_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,

  layout_type TEXT NOT NULL
    CONSTRAINT chk_ldr_layout_type CHECK (layout_type IN ('4-cut', '2x2-grid', '3-cut')),
  capture_mode TEXT NOT NULL DEFAULT 'cutout'
    CONSTRAINT chk_ldr_capture_mode CHECK (capture_mode IN ('cutout', 'split')),
  theme_bg_id TEXT NOT NULL,
  custom_bg_path TEXT NULL,
  filter_preset TEXT NOT NULL DEFAULT 'original',

  status TEXT NOT NULL DEFAULT 'waiting_partner'
    CONSTRAINT chk_ldr_status CHECK (status IN ('waiting_partner', 'completed', 'expired')),

  creator_slots JSONB NOT NULL DEFAULT '[]'::jsonb
    CONSTRAINT chk_ldr_creator_slots_array CHECK (jsonb_typeof(creator_slots) = 'array'),
  partner_slots JSONB NOT NULL DEFAULT '[]'::jsonb
    CONSTRAINT chk_ldr_partner_slots_array CHECK (jsonb_typeof(partner_slots) = 'array'),

  editor_state JSONB NOT NULL DEFAULT '{}'::jsonb
    CONSTRAINT chk_ldr_editor_state_obj CHECK (jsonb_typeof(editor_state) = 'object'),

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '72 hours')
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_ldr_drafts_share_token
  ON public.ldr_drafts (share_token);

-- Partial FK index speeds up ON DELETE SET NULL cascades and creator ownership RLS checks
CREATE INDEX IF NOT EXISTS idx_ldr_drafts_creator_user_id
  ON public.ldr_drafts (creator_user_id)
  WHERE creator_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ldr_drafts_expires_at
  ON public.ldr_drafts (expires_at);

CREATE INDEX IF NOT EXISTS idx_ldr_drafts_active_expires
  ON public.ldr_drafts (expires_at)
  WHERE status <> 'expired';

CREATE OR REPLACE FUNCTION public.set_ldr_drafts_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ldr_drafts_updated_at ON public.ldr_drafts;
CREATE TRIGGER trg_ldr_drafts_updated_at
  BEFORE UPDATE ON public.ldr_drafts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_ldr_drafts_updated_at();

GRANT SELECT, DELETE ON public.ldr_drafts TO authenticated;

ALTER TABLE public.ldr_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Creators can view their own drafts" ON public.ldr_drafts;
CREATE POLICY "Creators can view their own drafts"
  ON public.ldr_drafts FOR SELECT
  TO authenticated
  USING (creator_user_id IS NOT NULL AND (SELECT auth.uid()) = creator_user_id);

DROP POLICY IF EXISTS "Creators can delete their own drafts" ON public.ldr_drafts;
CREATE POLICY "Creators can delete their own drafts"
  ON public.ldr_drafts FOR DELETE
  TO authenticated
  USING (creator_user_id IS NOT NULL AND (SELECT auth.uid()) = creator_user_id);

-- Private bucket: default-deny RLS keeps objects inaccessible except via server-minted Signed URLs
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'ldr-drafts',
  'ldr-drafts',
  false,
  5242880,
  ARRAY['image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/png', 'image/webp'];
