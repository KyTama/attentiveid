#!/usr/bin/env bash
set -euo pipefail

host=''
user=''
port='22'
identity=''
known_hosts=''
bundle=''
checksum=''
manifest=''
environment=''
remote_root='/opt/attentive'

while [[ $# -gt 0 ]]; do
    case "$1" in
        --host) host="$2"; shift 2 ;;
        --user) user="$2"; shift 2 ;;
        --port) port="$2"; shift 2 ;;
        --identity) identity="$2"; shift 2 ;;
        --known-hosts) known_hosts="$2"; shift 2 ;;
        --bundle) bundle="$2"; shift 2 ;;
        --checksum) checksum="$2"; shift 2 ;;
        --manifest) manifest="$2"; shift 2 ;;
        --environment) environment="$2"; shift 2 ;;
        --remote-root) remote_root="$2"; shift 2 ;;
        *) printf 'Unknown argument: %s\n' "$1" >&2; exit 1 ;;
    esac
done

[[ -n "$host" && -n "$user" && "$port" =~ ^[0-9]+$ && "$port" -ge 1 && "$port" -le 65535 && -f "$identity" && -f "$known_hosts" ]] || { printf 'Strict SSH connection inputs are required\n' >&2; exit 1; }
[[ -f "$bundle" && -f "$checksum" && -f "$manifest" ]] || { printf 'Bundle, checksum, and release manifest are required\n' >&2; exit 1; }
[[ "$environment" =~ ^(staging|production)$ ]] || { printf 'Environment must be staging or production\n' >&2; exit 1; }

# Settings that arrive from GitHub secrets/variables (set on the workflow step). They are written only into the candidate file
# on the server, never into the release bundle or manifest that GitHub keeps as artifacts. Plain characters only.
extra_env=''
for name in SMTP_USER SMTP_PASS SMTP_HOST SMTP_PORT SMTP_FROM SMTP_FROM_NAME SMTP_REPLY_TO EMAIL_BULK_ENABLED EMAIL_BULK_REPLY_TO GOOGLE_DRIVE_REFRESH_TOKEN GMAIL_READ_REFRESH_TOKEN TEST_TRACKING_KEY FREE_SESSION_SHEET_ID GOOGLE_DRIVE_ROOT_FOLDER_NAME GOOGLE_DRIVE_ROOT_FOLDER_ID; do
    value="${!name:-}"
    [[ -n "$value" ]] || continue
    [[ "$value" =~ ^[A-Za-z0-9@._:/+=,\ -]+$ ]] || { printf '%s has characters that are not allowed in a deployment setting\n' "$name" >&2; exit 1; }
    extra_env+="${name}=${value}"$'\n'
done

ssh_options=(-i "$identity" -p "$port" -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$known_hosts")
scp_options=(-i "$identity" -P "$port" -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$known_hosts")
remote="$user@$host"
release_name="$(basename "$bundle")"
remote_upload="$remote_root/uploads/$release_name"

ssh "${ssh_options[@]}" "$remote" "install -d -m 0750 '$remote_root/uploads' '$remote_root/manifests/$environment'"
scp "${scp_options[@]}" "$bundle" "$checksum" "$manifest" "$remote:$remote_root/uploads/"
printf '%s' "$extra_env" | ssh "${ssh_options[@]}" "$remote" "
set -euo pipefail
extra_settings=\$(cat)
bundle='$remote_upload'
checksum='$remote_root/uploads/$(basename "$checksum")'
release_manifest='$remote_root/uploads/$(basename "$manifest")'
bundle_version=\$(sed -n 's/^BUNDLE_VERSION=//p' \"\$release_manifest\")
manifest_bundle_sha=\$(sed -n 's/^BUNDLE_SHA256=//p' \"\$release_manifest\")
checksum_bundle_sha=\$(awk '{ print \$1 }' \"\$checksum\")
actual_bundle_sha=\$(shasum -a 256 \"\$bundle\" | awk '{ print \$1 }')
[[ \"\$manifest_bundle_sha\" == \"\$checksum_bundle_sha\" && \"\$manifest_bundle_sha\" == \"\$actual_bundle_sha\" ]] || { printf 'Release bundle integrity verification failed\n' >&2; exit 1; }
bootstrap_dir=\$(mktemp -d)
trap 'rm -rf \"\$bootstrap_dir\"' EXIT
tar -xzf \"\$bundle\" -C \"\$bootstrap_dir\" -- scripts/deploy/install-release-bundle.sh deploy/install-manifest.txt
chmod 0700 \"\$bootstrap_dir/scripts/deploy/install-release-bundle.sh\"
\"\$bootstrap_dir/scripts/deploy/install-release-bundle.sh\" --bundle \"\$bundle\" --checksum \"\$checksum\" --version \"\$bundle_version\" --root '$remote_root'
candidate='$remote_root/manifests/$environment/candidate.env'
host_inventory='/etc/attentive/$environment.deploy.env'
[[ -f \"\$host_inventory\" ]] || { printf 'Host deployment inventory is missing: %s\n' \"\$host_inventory\" >&2; exit 1; }
( umask 077; cat \"\$host_inventory\" \"\$release_manifest\" >\"\$candidate\"; [[ -z \"\$extra_settings\" ]] || printf '%s\n' \"\$extra_settings\" >>\"\$candidate\" )
chmod 0600 \"\$candidate\"
'$remote_root/current/scripts/deploy/deploy.sh' --env-file \"\$candidate\" --root '$remote_root'
"

printf 'Remote deployment passed: %s\n' "$environment"
