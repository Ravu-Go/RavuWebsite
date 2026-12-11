#!/usr/bin/env bash
set -euo pipefail

node /assets/scripts/prestart.mjs /assets/nginx.template.conf /nginx.conf

private_storage=/app/storage/app/private
documents=$private_storage/partner-documents
# On the Dokploy volume, PHP-FPM owns uploads and group 33 is the API's www-data.
if awk -v path="$private_storage" '$2 == path { found = 1 } END { exit !found }' /proc/mounts; then
    install -d -o 65534 -g 33 -m 2750 "$documents"
    find "$documents" -xdev -type d -exec chgrp 33 {} + -exec chmod 2750 {} +
    find "$documents" -xdev -type f -exec chgrp 33 {} + -exec chmod 0640 {} +
    touch /app/bootstrap/cache/partner-documents-volume
fi

php-fpm -y /assets/php-fpm.conf &
exec nginx -c /nginx.conf
