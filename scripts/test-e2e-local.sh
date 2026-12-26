#!/usr/bin/env bash
# CI fallback for a failed preview. Only the disposable cluster created here
# may receive the schema and demo seed, even on a long-lived runner.
set -euo pipefail
tmp=$(mktemp -d /tmp/sqft-e2e.XXXXXXXX)
cleanup() {
  if [[ -f "$tmp/db/postmaster.pid" ]]; then
    pg_ctl -D "$tmp/db" -m fast -w stop
  fi
  rm -rf "$tmp"
}
trap cleanup EXIT

# Homebrew and Ubuntu can install the server tools outside PATH.
if command -v pg_config >/dev/null; then
  export PATH="$(pg_config --bindir):$PATH"
fi
if ! command -v initdb >/dev/null; then
  package="@embedded-postgres/$(node -p 'process.platform + "-" + process.arch')"
  npm install --prefix "$tmp" --no-audit --no-fund "$package@16.16.0-beta.19"
  export PATH="$tmp/node_modules/$package/native/bin:$PATH"
fi

free_port() {
  node -e 'const server = require("node:net").createServer();
    server.listen(0,"127.0.0.1",()=>{console.log(server.address().port);server.close()})'
}
# No TCP listener. The socket lives in the private temporary directory.
initdb -D "$tmp/db" -U postgres --locale=C -E UTF8 --auth=trust >/dev/null
pg_ctl -D "$tmp/db" -o "-h '' -k $tmp" -l "$tmp/postgres.log" -w start
app_port=$(free_port)

# Leave deployment and provider credentials out of the app and browser.
export PATH="$PWD/node_modules/.bin:$PATH"
run() {
  env -i PATH="$PATH" HOME="$HOME" CI=true NEXT_TELEMETRY_DISABLED=1 \
    DATABASE_URL="postgresql://postgres@localhost.invalid/postgres?host=$tmp" \
    PUBLIC_BASE_URL="http://localhost:$app_port" E2E_LOCAL_PORT="$app_port" \
    AUTH_SECRET="$(openssl rand -hex 32)" AUTH_TRUST_HOST=true \
    QBO_ENVIRONMENT=mock QBO_CLIENT_ID=local-test QBO_CLIENT_SECRET="$(openssl rand -hex 32)" \
    QBO_TOKEN_ENC_KEY="$(openssl rand -hex 32)" SUPER_ADMIN_EMAILS=admin@sqft.dev "$@"
}

run prisma db push
run tsx prisma/seed.ts >/dev/null
run npm run build
run env E2E_STRIPE_PORT="$(free_port)" E2E_SIGNING_FIXTURE="$(openssl rand -hex 32)" \
  playwright test --workers=1 --reporter=line "$@"
