#!/bin/sh
set -x

# Replace the statically built BUILT_NEXT_PUBLIC_WEBAPP_URL with run-time NEXT_PUBLIC_WEBAPP_URL
# NOTE: if these values are the same, this will be skipped.
scripts/replace-placeholder.sh "$BUILT_NEXT_PUBLIC_WEBAPP_URL" "$NEXT_PUBLIC_WEBAPP_URL"

# One image, two brands: the build bakes placeholders that become the Scheduler or Calla here.
# A placeholder is only present on the first start of a fresh container, so restarts skip it.
scripts/replace-placeholder.sh "__BRAND_APP_NAME__" "${BRAND_APP_NAME:-Scheduler}"
scripts/replace-placeholder.sh "__BRAND_COMPANY_NAME__" "${BRAND_COMPANY_NAME:-StudiUp, LLC}"
scripts/replace-placeholder.sh "brand-support@placeholder.invalid" "${BRAND_SUPPORT_EMAIL:-support@studiko.app}"
scripts/replace-placeholder.sh "#29292b" "${BRAND_COLOR:-#292929}"
scripts/replace-placeholder.sh "https://brand-privacy.placeholder.invalid" "${BRAND_PRIVACY_URL:-https://studiko.app/privacy}"
scripts/replace-placeholder.sh "https://brand-terms.placeholder.invalid" "${BRAND_TERMS_URL:-https://studiko.app/privacy}"
if [ -n "${BRAND:-}" ] && [ -d "apps/web/public/brands/${BRAND}" ]; then
  cp -R "apps/web/public/brands/${BRAND}/." apps/web/public/
fi

scripts/wait-for-it.sh ${DATABASE_HOST} -- echo "database is up"
/calcom/prisma-cli/node_modules/.bin/prisma migrate deploy --schema /calcom/packages/prisma/schema.prisma
node /calcom/scripts/seed-app-store.js
# Standalone server. HOSTNAME is the container id under Docker, so bind to every address instead.
HOSTNAME=0.0.0.0 PORT="${PORT:-3000}" exec node apps/web/server.js
