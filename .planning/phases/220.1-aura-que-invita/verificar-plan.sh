#!/usr/bin/env bash
# Verificación del orquestador después de cada plan (fases 220.1 y 221).
# Uso: verificar-plan.sh <commit-base> [ruta-de-la-linea-de-base.md]
# No cambia nada: solo lee. Compara el typecheck por pares contra la línea de base, corre tsc de la API,
# lint:tenant, eslint, prettier y compila el SCSS de los .vue tocados desde <commit-base>.
set -u
ROOT=/home/franco/projects/et-comunidad-2
BASE=${1:?falta el commit base}
BL=${2:-$ROOT/.planning/phases/220.1-aura-que-invita/220.1-TYPECHECK-BASELINE.md}
VUETSC=/home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc
SCSS=$ROOT/.planning/phases/220-barra-de-abajo-oraculo/220-scss-check.cjs
cd "$ROOT" || exit 1

echo "== estado"; git status --short
echo "== commits desde $BASE"; git log --oneline "$BASE"..HEAD
CH=$(git diff --name-only "$BASE"..HEAD)
echo "== archivos tocados"; echo "$CH" | sed 's/^/  /'
echo "== fuera de app/api/admin/.planning"; echo "$CH" | grep -vE '^(el-templo-app|el-templo-api|el-templo-admin|\.planning)/' || echo "  (ninguno)"
echo "== sensibles"; echo "$CH" | grep -E 'package\.json|pnpm-lock|version\.txt|\.env|capacitor\.config|android/|ios/' || echo "  (ninguno)"

pairs() { # $1 = carpeta de la app
  (cd "$ROOT/$1" && timeout 420 "$VUETSC" --noEmit -p tsconfig.json 2>&1 | grep -E "error TS[0-9]+" | sed -E 's/\(([0-9]+),[0-9]+\): error (TS[0-9]+).*/ \2/' | sort | uniq -c)
}
block() { # $1 = título de la sección en la línea de base
  awk -v t="$1" '$0==t{f=1;n=0;next} f&&/^```/{n++; if(n==4){exit} next} f&&n==3{print}' "$BL"
}
cmp_pairs() { # $1 carpeta, $2 título
  local now base
  now=$(pairs "$1" | sed -E 's/^ +//')
  base=$(block "$2" | sed -E 's/^ +//' | grep -v '^$')
  if [ "$now" = "$base" ]; then echo "  IGUAL a la línea de base ($(echo "$now" | wc -l) pares)"; else echo "  DISTINTO:"; diff <(echo "$base") <(echo "$now") | sed 's/^/    /'; fi
}

if echo "$CH" | grep -q '^el-templo-api/'; then
  echo "== API tsc"; (cd el-templo-api && node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | tail -15; echo "  salida=${PIPESTATUS[0]}")
  echo "== API lint:tenant"; pnpm --dir el-templo-api lint:tenant 2>&1 | grep -E "DISCREPANCIAS|ERROR|FALT" | head -5
  F=$(echo "$CH" | grep -E '^el-templo-api/.*\.ts$' | sed 's#^el-templo-api/##' | while read -r f; do [ -f "el-templo-api/$f" ] && echo "$f"; done)
  [ -n "$F" ] && { echo "== API eslint"; (cd el-templo-api && npx eslint $F 2>&1 | tail -15; echo "  salida=${PIPESTATUS[0]}"); echo "== API prettier"; (cd el-templo-api && npx prettier --check $F 2>&1 | tail -6); }
fi
for APP in el-templo-app el-templo-admin; do
  if echo "$CH" | grep -q "^$APP/"; then
    T="## Pares de la app"; [ "$APP" = el-templo-admin ] && T="## Pares del admin"
    echo "== $APP typecheck por pares"; cmp_pairs "$APP" "$T"
    F=$(echo "$CH" | grep -E "^$APP/.*\.(ts|vue)$" | sed "s#^$APP/##" | while read -r f; do [ -f "$APP/$f" ] && echo "$f"; done)
    [ -n "$F" ] && { echo "== $APP eslint"; (cd $APP && npx eslint $F 2>&1 | tail -15; echo "  salida=${PIPESTATUS[0]}"); echo "== $APP prettier"; (cd $APP && npx prettier --check $F 2>&1 | tail -6); }
    V=$(echo "$F" | grep -E '\.vue$')
    [ -n "$V" ] && { echo "== $APP scss"; (cd $APP && NODE_PATH=$PWD/node_modules node "$SCSS" $V; echo "  salida=$?"); }
  fi
done
echo "== fin"
