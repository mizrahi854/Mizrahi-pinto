-- The project (previously shared with the "mi-ze-batzel" app) is now dedicated to MIZRAHI FITNESS.
-- The other app's tables and functions are moved out of the API-exposed public schema into a private archive
-- schema (recoverable; drop the schema once the data is no longer needed).
create schema if not exists archive_mizebatzel;
revoke all on schema archive_mizebatzel from anon, authenticated, public;
alter table if exists public.kv set schema archive_mizebatzel;
alter table if exists public.blobs set schema archive_mizebatzel;
alter table if exists public.app_secret set schema archive_mizebatzel;
alter function public.mzb_blob_del(text, text) set schema archive_mizebatzel;
alter function public.mzb_blob_get(text, text) set schema archive_mizebatzel;
alter function public.mzb_blob_put(text, text, text, text) set schema archive_mizebatzel;
alter function public.mzb_kv_cas(text, text, jsonb, integer) set schema archive_mizebatzel;
alter function public.mzb_kv_get(text, text) set schema archive_mizebatzel;
revoke execute on all functions in schema archive_mizebatzel from anon, authenticated, public;
