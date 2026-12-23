#!/usr/bin/env bash
# Syncs strictly non-PII public website content tables and uploaded public media assets
# from a remote staging/production VPS into local development WITHOUT touching local
# `users`, `password_hash`, or `user_refresh_tokens` (never uses TRUNCATE ... CASCADE).
#
# Usage:
#   ./scripts/sync-vps-public.sh --host <ssh-host-alias> [--db attentive_staging] [--pg-container postgres-shared] [--api-container attentive-staging-api-1]

set -euo pipefail

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root_dir"

ssh_host="${VPS_SSH_HOST:-}"
remote_db="${VPS_PG_DB:-attentive_staging}"
pg_container="${VPS_PG_CONTAINER:-postgres-shared}"
api_container="${VPS_API_CONTAINER:-attentive-staging-api-1}"
skip_media="false"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --host) ssh_host="$2"; shift 2 ;;
    --db) remote_db="$2"; shift 2 ;;
    --pg-container) pg_container="$2"; shift 2 ;;
    --api-container) api_container="$2"; shift 2 ;;
    --skip-media) skip_media="true"; shift ;;
    *) printf 'Unknown argument: %s\n' "$1" >&2; exit 1 ;;
  esac
done

[[ -n "$ssh_host" ]] || {
  printf 'Usage: %s --host <ssh-host-alias> (or set VPS_SSH_HOST)\n' "$0" >&2
  exit 1
}

if [[ -f "$root_dir/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$root_dir/.env"
  set +a
fi

[[ -n "${DATABASE_URL:-}" ]] || {
  printf 'DATABASE_URL is required (set in .env or environment).\n' >&2
  exit 1
}

dump_file="$(mktemp "/tmp/attentive_vps_public_sync.XXXXXX.sql")"
trap 'rm -f "$dump_file"' EXIT

tables=(
  landing_aggregates
  landing_revisions
  landing_sections
  landing_section_translations
  landing_items
  landing_item_translations
  landing_preview_capabilities
  landing_schedules
  media_objects
  media_attachments
  psychologists
  psychologist_profiles
  psychologist_profile_translations
  psychologist_support_areas
  psychologist_specializations
  psychologist_specialization_translations
  articles
  article_revisions
  article_reviews
  article_publications
  sci_briefs
  sci_brief_files
  site_settings
  featured_products
  share_previews
  team_members
  lab_projects
)

table_args=""
delete_sql=""
for t in "${tables[@]}"; do
  table_args="$table_args -t public.$t"
  delete_sql+="DELETE FROM public.$t;"$'\n'
done

ssh -o BatchMode=yes "$ssh_host" \
  "docker exec '$pg_container' sh -c 'pg_dump -U \"\$POSTGRES_USER\" -d \"$remote_db\" --data-only --no-owner --no-privileges $table_args'" \
  | grep -vE '^(\\restrict|\\unrestrict|SET transaction_timeout)' > "$dump_file"

# IMPORTANT: Use DELETE FROM inside `session_replication_role = replica` instead of
# `TRUNCATE ... CASCADE`. Postgres TRUNCATE CASCADE wipes `users` and `user_refresh_tokens`
# via `users.psychologist_id -> psychologists.id` (ignoring ON DELETE SET NULL), which
# would reset local developer passwords and active login sessions.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<SQL
BEGIN;
SET LOCAL session_replication_role = 'replica';
$delete_sql
\i $dump_file
UPDATE public.users
SET psychologist_id = NULL
WHERE psychologist_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.psychologists p WHERE p.id = public.users.psychologist_id);
COMMIT;
SQL

# Seed default local accounts ONLY if missing (existing accounts & passwords are never altered).
(cd "$root_dir/apps/api" && bun run db:seed:users)

if [[ "$skip_media" != "true" ]]; then
  mkdir -p "$root_dir/apps/web/public/media/landing" \
           "$root_dir/apps/web/public/media/psychologists" \
           "$root_dir/apps/web/public/media/share"
  ssh -o BatchMode=yes "$ssh_host" \
    "docker exec '$api_container' tar -C /app/apps/api/uploads/media -czf - landing psychologists share" \
    | tar -C "$root_dir/apps/web/public/media" -xzf -
fi

printf 'VPS non-PII content sync completed (local users & passwords preserved untouched).\n'
