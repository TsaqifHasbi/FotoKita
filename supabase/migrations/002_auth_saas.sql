-- FotoKita Tahap 3: Auth, RBAC, Asset Catalog, and Pro Subscriptions

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- Remove overly broad permissive storage policy if 001 was applied from an older draft
DROP POLICY IF EXISTS "Deny direct anon access to ldr-drafts" ON storage.objects;

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS full_name TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'inactive',
  ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_profiles_role'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT chk_profiles_role CHECK (role IN ('free', 'pro', 'admin'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_profiles_subscription_status'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT chk_profiles_subscription_status
      CHECK (subscription_status IN ('inactive', 'active', 'expired'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_profiles_created_at
  ON public.profiles (created_at DESC);

-- Trigram index accelerates admin ILIKE '%query%' email searches without sequential scans
CREATE INDEX IF NOT EXISTS idx_profiles_email_trgm
  ON public.profiles USING gin (lower(email) gin_trgm_ops);

-- Partial index serves active Pro subscriber counts and expiration checks
CREATE INDEX IF NOT EXISTS idx_profiles_active_pro
  ON public.profiles (subscription_expires_at)
  WHERE role = 'pro' AND subscription_status = 'active';

-- Ensure FK and partial active indexes exist on ldr_drafts
CREATE INDEX IF NOT EXISTS idx_ldr_drafts_creator_user_id
  ON public.ldr_drafts (creator_user_id)
  WHERE creator_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ldr_drafts_active_expires
  ON public.ldr_drafts (expires_at)
  WHERE status <> 'expired';

-- Helper in unexposed private schema avoids RLS recursion and never trusts user_metadata
CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    avatar_url,
    role,
    subscription_status
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    NEW.raw_user_meta_data->>'avatar_url',
    'free',
    'inactive'
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name),
    avatar_url = COALESCE(public.profiles.avatar_url, EXCLUDED.avatar_url),
    updated_at = now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Prevent non-admin users from escalating role or subscription fields via self-update
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  IF (SELECT auth.uid()) IS NOT NULL
     AND COALESCE((SELECT auth.jwt()->>'role'), '') <> 'service_role'
     AND NOT (SELECT private.is_admin()) THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
       OR NEW.subscription_expires_at IS DISTINCT FROM OLD.subscription_expires_at THEN
      RAISE EXCEPTION 'Only administrators or verified billing webhooks can modify role and subscription fields.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_guard_privileged ON public.profiles;
CREATE TRIGGER trg_profiles_guard_privileged
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_privileged_columns();

CREATE TABLE IF NOT EXISTS public.assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL
    CONSTRAINT chk_assets_type CHECK (type IN ('frame', 'ldr_background', 'sticker')),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  file_url TEXT NOT NULL,
  is_premium BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Partial composite index matches public studio catalog queries (WHERE is_active = true ORDER BY created_at DESC)
CREATE INDEX IF NOT EXISTS idx_assets_active_type_created
  ON public.assets (type, created_at DESC)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_assets_created_at
  ON public.assets (created_at DESC);

CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_name TEXT NOT NULL
    CONSTRAINT chk_transactions_plan CHECK (plan_name IN ('pro_weekly', 'pro_monthly')),
  amount INTEGER NOT NULL
    CONSTRAINT chk_transactions_amount CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CONSTRAINT chk_transactions_status CHECK (status IN ('pending', 'paid', 'failed')),
  payment_ref TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_created
  ON public.transactions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_pending_created
  ON public.transactions (created_at)
  WHERE status = 'pending';

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.assets TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.assets TO authenticated;
GRANT SELECT ON public.transactions TO authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Profiles readable by owner or admin" ON public.profiles;
CREATE POLICY "Profiles readable by owner or admin"
  ON public.profiles FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Profiles updatable by owner or admin" ON public.profiles;
CREATE POLICY "Profiles updatable by owner or admin"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id OR (SELECT private.is_admin()))
  WITH CHECK ((SELECT auth.uid()) = id OR (SELECT private.is_admin()));

ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active assets readable by everyone" ON public.assets;
CREATE POLICY "Active assets readable by everyone"
  ON public.assets FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "Admins can read all assets" ON public.assets;
CREATE POLICY "Admins can read all assets"
  ON public.assets FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can insert assets" ON public.assets;
CREATE POLICY "Admins can insert assets"
  ON public.assets FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can update assets" ON public.assets;
CREATE POLICY "Admins can update assets"
  ON public.assets FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can delete assets" ON public.assets;
CREATE POLICY "Admins can delete assets"
  ON public.assets FOR DELETE
  TO authenticated
  USING ((SELECT private.is_admin()));

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Transactions readable by owner or admin" ON public.transactions;
CREATE POLICY "Transactions readable by owner or admin"
  ON public.transactions FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id OR (SELECT private.is_admin()));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'public-assets',
  'public-assets',
  true,
  5242880,
  ARRAY['image/png', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE
SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/png', 'image/webp', 'image/svg+xml'];

DROP POLICY IF EXISTS "Public read access for public-assets" ON storage.objects;
CREATE POLICY "Public read access for public-assets"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'public-assets');

DROP POLICY IF EXISTS "Admins can upload to public-assets" ON storage.objects;
CREATE POLICY "Admins can upload to public-assets"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'public-assets' AND (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can update public-assets" ON storage.objects;
CREATE POLICY "Admins can update public-assets"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'public-assets' AND (SELECT private.is_admin()))
  WITH CHECK (bucket_id = 'public-assets' AND (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins can delete public-assets" ON storage.objects;
CREATE POLICY "Admins can delete public-assets"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'public-assets' AND (SELECT private.is_admin()));
