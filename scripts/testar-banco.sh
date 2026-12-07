#!/usr/bin/env bash
# Valida a migração do Supabase num PostgreSQL 16 temporário (Docker) e roda os testes de regras/RLS.
set -euo pipefail
cd "$(dirname "$0")/.."
NOME="mug-teste-banco-$$"
docker run -d --rm --name "$NOME" -e POSTGRES_PASSWORD=teste -e TZ=America/Fortaleza postgres:16-alpine >/dev/null
trap 'docker stop "$NOME" >/dev/null' EXIT
until docker exec "$NOME" pg_isready -U postgres >/dev/null 2>&1; do sleep 0.5; done
sleep 1
for arquivo in supabase/tests/00_stub_supabase.sql supabase/migrations/*.sql supabase/tests/10_regras_banco.sql; do
  echo ">> $arquivo"
  docker exec -i "$NOME" psql -q -v ON_ERROR_STOP=1 -U postgres -d postgres < "$arquivo" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /   /'
done
