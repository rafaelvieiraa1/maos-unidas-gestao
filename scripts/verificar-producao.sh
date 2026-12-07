#!/usr/bin/env bash
# Verificação de disponibilidade (uptime) do Mãos Unidas Gestão em produção.
#
# Uso:  bash scripts/verificar-producao.sh [URL]   (padrão: https://maos-unidas-gestao.vercel.app)
#
# Checa o front-end (Vercel), o pacote do app, o service worker (PWA), os cabeçalhos de segurança
# e o back-end (Supabase Auth). Cada verificação tem até 3 tentativas com 15 s de intervalo, para que
# uma oscilação momentânea da rede não vire alarme falso. Sai com código 1 se algo estiver fora do ar
# (status DOWN) — é isso que faz o workflow "Monitoramento" falhar e abrir o alerta.
# Escreve um resumo em Markdown em $GITHUB_STEP_SUMMARY quando roda no GitHub Actions.
set -uo pipefail

URL="${1:-https://maos-unidas-gestao.vercel.app}"
URL="${URL%/}"
TENTATIVAS="${TENTATIVAS:-3}"
INTERVALO="${INTERVALO:-15}"
LIMITE_LENTO_S="${LIMITE_LENTO_S:-10}"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

falhas=0
linhas=()

# requisicao NOME URL [HEADER] → grava corpo em $TMP/corpo, cabeçalhos em $TMP/cabecalhos;
# define HTTP_STATUS e TEMPO_MS.
requisicao() {
  local alvo="$1" cabecalho="${2:-}"
  local args=(-sS -L --max-time 20 -o "$TMP/corpo" -D "$TMP/cabecalhos" -w '%{http_code} %{time_total}')
  [[ -n "$cabecalho" ]] && args+=(-H "$cabecalho")
  local saida
  saida="$(curl "${args[@]}" "$alvo" 2>"$TMP/erro")" || saida="000 0"
  HTTP_STATUS="${saida%% *}"
  TEMPO_MS="$(awk -v t="${saida##* }" 'BEGIN { printf "%d", t * 1000 }')"
}

# verificar NOME URL CONDICAO [HEADER] — CONDICAO é uma função que valida $TMP/corpo e $TMP/cabecalhos.
verificar() {
  local nome="$1" alvo="$2" condicao="$3" cabecalho="${4:-}"
  local tentativa detalhe=""
  for ((tentativa = 1; tentativa <= TENTATIVAS; tentativa++)); do
    requisicao "$alvo" "$cabecalho"
    if [[ "$HTTP_STATUS" == "200" ]]; then
      if detalhe="$($condicao)"; then
        if ((TEMPO_MS <= LIMITE_LENTO_S * 1000)); then
          linhas+=("| 🟢 UP | $nome | $HTTP_STATUS | ${TEMPO_MS} ms | ${detalhe:-ok} |")
          echo "UP    $nome ($HTTP_STATUS, ${TEMPO_MS} ms)"
          return 0
        fi
        detalhe="lento: ${TEMPO_MS} ms (limite ${LIMITE_LENTO_S} s)"
      fi
    elif [[ "$HTTP_STATUS" == "000" ]]; then
      detalhe="sem resposta: $(head -c 120 "$TMP/erro" | tr '\n|' '  ')"
    else
      detalhe="HTTP $HTTP_STATUS"
    fi
    ((tentativa < TENTATIVAS)) && sleep "$INTERVALO"
  done
  linhas+=("| 🔴 DOWN | $nome | $HTTP_STATUS | ${TEMPO_MS} ms | $detalhe |")
  echo "DOWN  $nome ($HTTP_STATUS, ${TEMPO_MS} ms) — $detalhe"
  falhas=$((falhas + 1))
  return 1
}

# ---- Condições ---------------------------------------------------------------
pagina_do_app() {
  grep -q '<app-root' "$TMP/corpo" && grep -q 'Mãos Unidas Gestão' "$TMP/corpo" && echo "HTML do app carregado" && return 0
  echo "HTML sem <app-root>" && return 1
}
cabecalhos_seguranca() {
  grep -qi '^content-security-policy:' "$TMP/cabecalhos" && grep -qi '^strict-transport-security:' "$TMP/cabecalhos" \
    && echo "CSP e HSTS presentes" && return 0
  echo "CSP/HSTS ausentes" && return 1
}
pacote_js() {
  [[ -s "$TMP/corpo" ]] && echo "$(($(wc -c <"$TMP/corpo") / 1024)) KB" && return 0
  echo "arquivo vazio" && return 1
}
service_worker() {
  grep -q '"configVersion"' "$TMP/corpo" && echo "manifesto do PWA válido" && return 0
  echo "ngsw.json inválido" && return 1
}
supabase_saudavel() {
  echo "Auth respondendo" && return 0
}

# ---- Verificações -------------------------------------------------------------
echo "Verificando $URL ($(date -u '+%Y-%m-%d %H:%M UTC'))"

if verificar "Front-end: página inicial (/)" "$URL/" pagina_do_app; then
  cp "$TMP/corpo" "$TMP/index.html"
  verificar "Segurança: cabeçalhos CSP e HSTS" "$URL/" cabecalhos_seguranca
  verificar "Front-end: apresentação (/sobre)" "$URL/sobre" pagina_do_app

  MAIN_JS="$(grep -oE 'main-[A-Za-z0-9_-]+\.js' "$TMP/index.html" | head -1)"
  if [[ -n "$MAIN_JS" ]] && verificar "Front-end: pacote do app ($MAIN_JS)" "$URL/$MAIN_JS" pacote_js; then
    # A URL do Supabase e a chave PÚBLICA (anon/publishable) já vão no pacote do navegador por projeto.
    SUPABASE_URL="$(grep -oE 'https://[a-z0-9]+\.supabase\.co' "$TMP/corpo" | head -1)"
    SUPABASE_CHAVE="$(grep -oE 'sb_publishable_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+' "$TMP/corpo" | head -1)"
    if [[ -n "$SUPABASE_URL" && -n "$SUPABASE_CHAVE" ]]; then
      verificar "Back-end: Supabase Auth (/auth/v1/health)" "$SUPABASE_URL/auth/v1/health" supabase_saudavel "apikey: $SUPABASE_CHAVE"
    else
      linhas+=("| ⚪ — | Back-end: Supabase | — | — | não configurado (Modo Demonstração) |")
    fi
  fi
  verificar "PWA: service worker (ngsw.json)" "$URL/ngsw.json" service_worker
fi

# ---- Resumo -------------------------------------------------------------------
if ((falhas == 0)); then status="🟢 **UP** — todas as verificações passaram"; else status="🔴 **DOWN** — $falhas verificação(ões) falharam"; fi
resumo="$(
  echo "## Monitoramento de produção — $URL"
  echo
  echo "$status · $(TZ=America/Fortaleza date '+%d/%m/%Y %H:%M') (horário de João Pessoa)"
  echo
  echo "| Status | Verificação | HTTP | Tempo | Detalhe |"
  echo "| --- | --- | --- | --- | --- |"
  printf '%s\n' "${linhas[@]}"
)"
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then echo "$resumo" >>"$GITHUB_STEP_SUMMARY"; fi
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  {
    echo "falhas=$falhas"
    echo "resumo<<FIM_RESUMO"
    echo "$resumo"
    echo "FIM_RESUMO"
  } >>"$GITHUB_OUTPUT"
fi

((falhas == 0))
