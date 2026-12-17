-- Optional private storage bucket setup for FotoKita Border & Frame Popularity Analytics.
-- Note: The Next.js backend also auto-creates this private bucket via SUPABASE_SERVICE_ROLE_KEY on first export.

insert into storage.buckets (id, name, public)
values ('app-telemetry', 'app-telemetry', false)
on conflict (id) do nothing;
