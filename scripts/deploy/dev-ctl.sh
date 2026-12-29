#!/usr/bin/env bash
set -euo pipefail

# Manual operator CLI for the isolated, on-demand Attentive dev environment.
# Intended to live on the host at /opt/attentive-dev/ctl.sh alongside compose.dev.yml and .env.secret.

DEV_ROOT="${DEV_ROOT:-/opt/attentive-dev}"
COMPOSE_FILE="${COMPOSE_FILE:-$DEV_ROOT/compose.dev.yml}"
SECRET_FILE="${HOST_SECRET_FILE:-$DEV_ROOT/.env.secret}"
TAG_FILE="${TAG_FILE:-$DEV_ROOT/.current-tag}"
COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-attentive-dev}"
DEV_DOMAIN="${DEV_DOMAIN:-dev.enialslab.duckdns.org}"
FRONTEND_URL="${FRONTEND_URL:-https://${DEV_DOMAIN}}"
INGRESS_NETWORK="${INGRESS_NETWORK:-caddy-proxy}"
POSTGRES_NETWORK="${POSTGRES_NETWORK:-postgres-shared}"
POSTGRES_CONTAINER="${POSTGRES_CONTAINER:-postgres-shared}"
DEV_DB="${DEV_DB:-attentive_dev}"
STAGING_DB="${STAGING_DB:-attentive_staging}"
STAGING_MEDIA_VOLUME="${STAGING_MEDIA_VOLUME:-attentive-staging_attentive_media}"
DEV_MEDIA_VOLUME="${DEV_MEDIA_VOLUME:-${COMPOSE_PROJECT_NAME}_attentive_dev_media}"
AUTOSTOP_UNIT="${AUTOSTOP_UNIT:-attentive-dev-autostop}"
DEFAULT_AUTOSTOP="${DEFAULT_AUTOSTOP:-24h}"

export COMPOSE_PROJECT_NAME FRONTEND_URL INGRESS_NETWORK POSTGRES_NETWORK
export HOST_SECRET_FILE="$SECRET_FILE"

current_tag() {
    if [[ -n "${DEV_IMAGE_TAG:-}" ]]; then
        printf '%s' "$DEV_IMAGE_TAG"
    elif [[ -f "$TAG_FILE" ]]; then
        tr -d '[:space:]' <"$TAG_FILE"
    else
        printf 'dev'
    fi
}

export_images() {
    local tag="$1"
    export WEB_IMAGE="ghcr.io/kytama/attentiveid-web:${tag}"
    export API_IMAGE="ghcr.io/kytama/attentiveid-api:${tag}"
}

compose() {
    docker compose -f "$COMPOSE_FILE" "$@"
}

is_dev_running() {
    local running
    running="$(compose ps --status running -q 2>/dev/null || true)"
    [[ -n "$running" ]]
}

require_setup() {
    [[ -f "$COMPOSE_FILE" ]] || { printf 'Missing compose file: %s\n' "$COMPOSE_FILE" >&2; exit 1; }
    [[ -f "$SECRET_FILE" ]] || { printf 'Missing secret file: %s\n' "$SECRET_FILE" >&2; exit 1; }
    local mode
    mode="$(stat -c '%a' "$SECRET_FILE" 2>/dev/null || stat -f '%Lp' "$SECRET_FILE")"
    [[ "$mode" == "600" || "$mode" == "400" ]] || {
        printf 'Secret file %s must have mode 0600 or 0400 (got %s)\n' "$SECRET_FILE" "$mode" >&2
        exit 1
    }
}

cancel_autostop() {
    if command -v systemctl >/dev/null 2>&1; then
        sudo -n systemctl stop "${AUTOSTOP_UNIT}.timer" >/dev/null 2>&1 || true
        sudo -n systemctl reset-failed "${AUTOSTOP_UNIT}.timer" "${AUTOSTOP_UNIT}.service" >/dev/null 2>&1 || true
    fi
}

schedule_autostop() {
    local duration="$1"
    cancel_autostop
    if [[ "$duration" == "0" || "$duration" == "off" || "$duration" == "none" ]]; then
        printf 'Auto-stop disabled for this session. Remember to run "%s down" when done.\n' "$0"
        return 0
    fi
    if ! command -v systemd-run >/dev/null 2>&1; then
        printf 'Warning: systemd-run not found; auto-stop timer not scheduled.\n' >&2
        return 0
    fi
    local self_path
    self_path="$(readlink -f "$0" 2>/dev/null || printf '%s' "$0")"
    sudo -n systemd-run \
        --unit="$AUTOSTOP_UNIT" \
        --on-active="$duration" \
        --timer-property=AccuracySec=1min \
        --description="Auto-stop on-demand attentive-dev stack (checks ON state first)" \
        "$self_path" auto-shutdown >/dev/null
    printf 'Auto-stop scheduled in %s (%s.timer -> %s auto-shutdown)\n' "$duration" "$AUTOSTOP_UNIT" "$self_path"
}

wait_public_health() {
    local url="https://${DEV_DOMAIN}/api/health"
    local attempts=25
    for ((i = 1; i <= attempts; i++)); do
        local code
        code="$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 5 "$url" || true)"
        if [[ "$code" == "200" || "$code" == "401" ]]; then
            printf 'Public edge check OK: %s (HTTP %s)\n' "$url" "$code"
            return 0
        fi
        sleep 2
    done
    printf 'Warning: public edge check did not succeed within %ss (%s)\n' "$((attempts * 2))" "$url" >&2
    return 1
}

cmd_up() {
    require_setup
    local duration="${1:-$DEFAULT_AUTOSTOP}"
    local tag
    tag="$(current_tag)"
    export_images "$tag"
    printf 'Starting %s (tag: %s)...\n' "$COMPOSE_PROJECT_NAME" "$tag"
    compose up -d --remove-orphans --wait
    wait_public_health || true
    schedule_autostop "$duration"
    printf 'Dev URL: https://%s\n' "$DEV_DOMAIN"
}

cmd_down() {
    local tag
    tag="$(current_tag)"
    export_images "$tag"
    printf 'Stopping %s (DB and media volume preserved)...\n' "$COMPOSE_PROJECT_NAME"
    compose down --remove-orphans
    cancel_autostop
    printf '%s is now OFF (0 MiB container RAM).\n' "$COMPOSE_PROJECT_NAME"
}

cmd_auto_shutdown() {
    local tag
    tag="$(current_tag)"
    export_images "$tag"
    if ! is_dev_running; then
        printf '[auto-shutdown] %s is already OFF; nothing to shut down.\n' "$COMPOSE_PROJECT_NAME"
        return 0
    fi
    printf '[auto-shutdown] %s is ON; shutting down after scheduled window...\n' "$COMPOSE_PROJECT_NAME"
    cmd_down
}

cmd_arm_autostop() {
    local duration="${1:-$DEFAULT_AUTOSTOP}"
    local tag
    tag="$(current_tag)"
    export_images "$tag"
    if ! is_dev_running; then
        printf '%s is currently OFF; auto-stop timer not armed.\n' "$COMPOSE_PROJECT_NAME"
        cancel_autostop
        return 0
    fi
    schedule_autostop "$duration"
}

cmd_migrate() {
    require_setup
    local tag
    tag="$(current_tag)"
    export_images "$tag"
    printf 'Running Drizzle migrations against %s (tag: %s)...\n' "$DEV_DB" "$tag"
    compose --profile maintenance run --rm --no-deps migrate
}

cmd_seed() {
    require_setup
    local tag
    tag="$(current_tag)"
    export_images "$tag"
    printf 'Seeding landing content and psychologists into %s...\n' "$DEV_DB"
    compose --profile maintenance run --rm --no-deps seed-landing
    compose --profile maintenance run --rm --no-deps seed-psychologists
}

cmd_deploy() {
    require_setup
    local tag="${1:-dev}"
    local duration="${2:-$DEFAULT_AUTOSTOP}"
    export_images "$tag"
    printf '%s\n' "$tag" >"$TAG_FILE"
    printf 'Pulling dev images (%s, %s)...\n' "$WEB_IMAGE" "$API_IMAGE"
    compose --profile maintenance pull web api migrate
    printf 'Running database migrations on %s...\n' "$DEV_DB"
    compose --profile maintenance run --rm --no-deps migrate
    printf 'Starting updated %s stack...\n' "$COMPOSE_PROJECT_NAME"
    compose up -d --remove-orphans --wait
    wait_public_health || true
    schedule_autostop "$duration"
    # Safely reclaim only dangling (untagged, unreferenced) layers; staging images are untouched.
    docker image prune -f >/dev/null 2>&1 || true
    printf 'Deploy complete: https://%s (tag: %s)\n' "$DEV_DOMAIN" "$tag"
}

cmd_status() {
    local tag
    tag="$(current_tag)"
    export_images "$tag"
    printf '=== %s (configured tag: %s) ===\n' "$COMPOSE_PROJECT_NAME" "$tag"
    compose ps -a
    local running
    running="$(compose ps -q 2>/dev/null || true)"
    if [[ -n "$running" ]]; then
        printf '\n=== Memory & CPU ===\n'
        # shellcheck disable=SC2086
        docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}' $running
    else
        printf '\nState: OFF (0 containers running)\n'
    fi
    if command -v systemctl >/dev/null 2>&1; then
        printf '\n=== Auto-stop Timer ===\n'
        systemctl list-timers --all "${AUTOSTOP_UNIT}.timer" --no-pager 2>/dev/null || printf 'No active auto-stop timer.\n'
    fi
    printf '\n=== Host Memory ===\n'
    free -h
}

cmd_create_admin() {
    require_setup
    local email="${1:-}"
    local display_name="${2:-Dev Admin}"
    if [[ -z "$email" ]]; then
        printf 'Usage: %s create-admin <email> [display-name]\n' "$0" >&2
        exit 1
    fi
    local password=''
    local confirm=''
    read -r -s -p "New superadmin password for ${email} (min 14 chars): " password
    printf '\n'
    read -r -s -p "Confirm password: " confirm
    printf '\n'
    if [[ "$password" != "$confirm" ]]; then
        printf 'Passwords do not match.\n' >&2
        exit 1
    fi
    if [[ "${#password}" -lt 14 ]]; then
        printf 'Password must be at least 14 characters.\n' >&2
        exit 1
    fi
    local normalized_email
    normalized_email="$(printf '%s' "$email" | tr '[:upper:]' '[:lower:]' | xargs)"
    local pg_admin
    pg_admin="$(docker exec "$POSTGRES_CONTAINER" sh -c 'printf "%s" "$POSTGRES_USER"')"
    [[ -n "$pg_admin" ]] || { printf 'Could not determine PostgreSQL admin user\n' >&2; exit 1; }
    local tag
    tag="$(current_tag)"
    export_images "$tag"
    local hash
    hash="$(compose --profile maintenance run --rm --no-deps \
        -e ADMIN_PASSWORD="$password" \
        --entrypoint bun \
        migrate -e '
const hash = await Bun.password.hash(process.env.ADMIN_PASSWORD!, {
  algorithm: "argon2id",
  memoryCost: 65536,
  timeCost: 3,
});
process.stdout.write(hash);
')"
    unset password confirm
    [[ -n "$hash" ]] || { printf 'Failed to compute password hash.\n' >&2; exit 1; }

    docker exec -i "$POSTGRES_CONTAINER" psql \
        -v ON_ERROR_STOP=1 \
        -v email="$normalized_email" \
        -v name="$display_name" \
        -v hash="$hash" \
        -U "$pg_admin" \
        -d "$DEV_DB" <<'SQL' >/dev/null
INSERT INTO public.users (email, name, password_hash, role, status)
VALUES (:'email', :'name', :'hash', 'superadmin', 'active')
ON CONFLICT (email) DO UPDATE
  SET name = EXCLUDED.name,
      password_hash = EXCLUDED.password_hash,
      role = 'superadmin',
      status = 'active',
      updated_at = NOW();
SQL
    unset hash
    printf 'Superadmin ready in %s: %s\n' "$DEV_DB" "$normalized_email"
}

cmd_sync_staging() {
    require_setup
    local pg_admin
    pg_admin="$(docker exec "$POSTGRES_CONTAINER" sh -c 'printf "%s" "$POSTGRES_USER"')"
    [[ -n "$pg_admin" ]] || { printf 'Could not determine PostgreSQL admin user\n' >&2; exit 1; }

    local has_schema
    has_schema="$(docker exec "$POSTGRES_CONTAINER" psql -tAc "SELECT to_regclass('public.landing_aggregates');" -U "$pg_admin" -d "$DEV_DB" | tr -d '[:space:]')"
    if [[ "$has_schema" != "landing_aggregates" ]]; then
        printf 'Target database %s has no schema yet. Run "%s deploy" or "%s migrate" first.\n' "$DEV_DB" "$0" "$0" >&2
        exit 1
    fi

    # Non-PII CMS and public catalog tables ONLY.
    # Explicitly excludes users, user_refresh_tokens, bookings, booking_clinical_intakes,
    # assessment_*, email_*, free_session_submissions, feedback_*, measure_*, qr_codes.
    local tables=(
        landing_aggregates
        landing_revisions
        landing_sections
        landing_section_translations
        landing_items
        landing_item_translations
        landing_schedules
        psychologists
        psychologist_profiles
        psychologist_profile_translations
        psychologist_specializations
        psychologist_specialization_translations
        psychologist_support_areas
        articles
        article_revisions
        article_publications
        featured_products
        team_members
        site_settings
        share_previews
        media_objects
        media_attachments
    )

    local dump_args=()
    local truncate_list=''
    for tbl in "${tables[@]}"; do
        dump_args+=(-t "public.${tbl}")
        if [[ -z "$truncate_list" ]]; then
            truncate_list="public.${tbl}"
        else
            truncate_list="${truncate_list}, public.${tbl}"
        fi
    done

    printf 'Syncing non-PII public/CMS tables from %s -> %s...\n' "$STAGING_DB" "$DEV_DB"
    docker exec "$POSTGRES_CONTAINER" psql -v ON_ERROR_STOP=1 -U "$pg_admin" -d "$DEV_DB" \
        -c "TRUNCATE TABLE ${truncate_list} RESTART IDENTITY CASCADE;"

    docker exec "$POSTGRES_CONTAINER" pg_dump \
        -U "$pg_admin" \
        --data-only \
        --disable-triggers \
        --no-owner \
        --no-privileges \
        "${dump_args[@]}" \
        "$STAGING_DB" \
    | docker exec -i "$POSTGRES_CONTAINER" psql -v ON_ERROR_STOP=1 -U "$pg_admin" -d "$DEV_DB" >/dev/null

    if docker volume inspect "$STAGING_MEDIA_VOLUME" >/dev/null 2>&1; then
        printf 'Copying media files (read-only) from %s -> %s...\n' "$STAGING_MEDIA_VOLUME" "$DEV_MEDIA_VOLUME"
        docker volume create "$DEV_MEDIA_VOLUME" >/dev/null
        docker run --rm \
            -v "${STAGING_MEDIA_VOLUME}:/src:ro" \
            -v "${DEV_MEDIA_VOLUME}:/dst" \
            alpine:3.20 \
            sh -c 'cp -a /src/. /dst/'
    else
        printf 'Skipping media volume sync (%s not found).\n' "$STAGING_MEDIA_VOLUME"
    fi

    printf 'Non-PII sync complete. PII/user/booking tables in %s were NOT touched.\n' "$DEV_DB"
}

cmd_set_basic_auth() {
    local username="${1:-}"
    if [[ -z "$username" ]]; then
        printf 'Usage: %s set-basic-auth <username>\n' "$0" >&2
        exit 1
    fi
    if [[ ! "$username" =~ ^[a-zA-Z0-9._-]+$ ]]; then
        printf 'Username must contain only letters, digits, dot, underscore, or hyphen.\n' >&2
        exit 1
    fi
    local caddyfile="${CADDYFILE_PATH:-/root/stacks/caddy/Caddyfile}"
    local caddy_container="${CADDY_CONTAINER:-caddy}"
    local password=''
    local confirm=''
    read -r -s -p "New Basic Auth password for ${username} (min 12 chars): " password
    printf '\n'
    read -r -s -p "Confirm password: " confirm
    printf '\n'
    if [[ "$password" != "$confirm" ]]; then
        printf 'Passwords do not match.\n' >&2
        exit 1
    fi
    if [[ "${#password}" -lt 12 ]]; then
        printf 'Password must be at least 12 characters.\n' >&2
        exit 1
    fi

    local hash
    hash="$(printf '%s\n%s\n' "$password" "$password" | docker exec -i "$caddy_container" caddy hash-password --algorithm bcrypt --bcrypt-cost 12 | tail -n 1 | tr -d '[:space:]')"
    unset password confirm
    [[ "$hash" == \$2* ]] || { printf 'Failed to generate bcrypt hash via caddy.\n' >&2; exit 1; }

    local hash_file
    hash_file="$(umask 077 && mktemp)"
    printf '%s' "$hash" >"$hash_file"
    unset hash

    sudo -n bash -se "$caddyfile" "$caddy_container" "$username" "$hash_file" <<'REMOTE_CADDY'
set -euo pipefail
CADDYFILE="$1"
CADDY_CONTAINER="$2"
USER_NAME="$3"
HASH_FILE="$4"
PASS_HASH="$(cat "$HASH_FILE")"
rm -f "$HASH_FILE"

grep -q '# BEGIN ATTENTIVE_DEV_BASIC_AUTH' "$CADDYFILE" || {
    printf 'Missing ATTENTIVE_DEV_BASIC_AUTH marker in %s\n' "$CADDYFILE" >&2
    exit 1
}

TMP_FILE="$(mktemp)"
trap 'rm -f "$TMP_FILE"' EXIT

awk -v user="$USER_NAME" -v hash="$PASS_HASH" '
    /# BEGIN ATTENTIVE_DEV_BASIC_AUTH/ {
        print
        printf "\t\t\t%s %s\n", user, hash
        in_block = 1
        next
    }
    /# END ATTENTIVE_DEV_BASIC_AUTH/ {
        in_block = 0
        print
        next
    }
    !in_block { print }
' "$CADDYFILE" > "$TMP_FILE"

docker exec -i "$CADDY_CONTAINER" caddy validate --adapter caddyfile --config - < "$TMP_FILE" >/dev/null
# Write in-place to preserve host inode and sync into running container inode (zero downtime).
cat "$TMP_FILE" > "$CADDYFILE"
docker exec -i "$CADDY_CONTAINER" sh -c 'cat > /etc/caddy/Caddyfile' < "$CADDYFILE"
docker exec "$CADDY_CONTAINER" caddy reload --config /etc/caddy/Caddyfile >/dev/null
REMOTE_CADDY
    rm -f "$hash_file"
    printf 'Basic Auth updated for https://%s (username: %s).\n' "$DEV_DOMAIN" "$username"
}

cmd_logs() {
    local tag
    tag="$(current_tag)"
    export_images "$tag"
    compose logs -f --tail=100 "$@"
}

cmd_help() {
    cat <<EOF
Usage: $(basename "$0") <command> [args]

Commands:
  deploy [tag=dev] [duration=24h]  Pull GHCR dev images, run migrations on attentive_dev, start stack + auto-stop
  up [duration=24h]                Start dev stack with auto-stop timer (pass "0" to disable auto-stop)
  down                             Stop & remove dev containers (preserves attentive_dev DB & media volume)
  arm-autostop [duration=24h]      Reset/arm auto-shutdown timer if dev stack is currently ON
  auto-shutdown                    State-checked shutdown (checks if dev is ON before stopping; used by timer)
  status                           Show container state, RAM usage, and auto-stop timer
  migrate                          Run Drizzle migrations on attentive_dev
  seed                             Run seed-landing & seed-psychologists on attentive_dev
  create-admin <email> [name]      Create/reset a superadmin login in attentive_dev (interactive password prompt)
  set-basic-auth <username>        Set/rotate Caddy HTTP Basic Auth credentials for dev domain (interactive prompt)
  sync-staging                     Clone non-PII CMS/public tables + media (read-only) from staging into dev
  logs [service]                   Follow container logs (web | api)
EOF
}

subcommand="${1:-help}"
shift || true

case "$subcommand" in
    up) cmd_up "$@" ;;
    down) cmd_down "$@" ;;
    arm-autostop) cmd_arm_autostop "$@" ;;
    auto-shutdown) cmd_auto_shutdown "$@" ;;
    deploy) cmd_deploy "$@" ;;
    status) cmd_status "$@" ;;
    migrate) cmd_migrate "$@" ;;
    seed) cmd_seed "$@" ;;
    create-admin) cmd_create_admin "$@" ;;
    set-basic-auth) cmd_set_basic_auth "$@" ;;
    sync-staging) cmd_sync_staging "$@" ;;
    logs) cmd_logs "$@" ;;
    help|-h|--help) cmd_help ;;
    *) printf 'Unknown command: %s\n\n' "$subcommand" >&2; cmd_help >&2; exit 1 ;;
esac
