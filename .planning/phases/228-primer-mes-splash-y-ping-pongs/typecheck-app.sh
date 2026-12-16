#!/usr/bin/env bash
# Chequeo de tipos de el-templo-app para la fase 228 (B1 de 228-REVISION-PLANES.md).
# La app no tiene vue-tsc propio: se usa el de el-templo-web del checkout principal (solo lectura del binario).
# Uso:
#   bash typecheck-app.sh          compara contra 228-TYPECHECK-BASE-app.txt. Sale 0 si no hay errores nuevos.
#   bash typecheck-app.sh --base   genera la base (SOLO el plan 228-01, una vez).
# Los errores se comparan sin linea ni columna, ordenados, como multiconjunto (comm).
set -u
FASE="/home/franco/projects/et-primer-mes/.planning/phases/228-primer-mes-splash-y-ping-pongs"
APP="/home/franco/projects/et-primer-mes/el-templo-app"
VUETSC="/home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc"
BASE="$FASE/228-TYPECHECK-BASE-app.txt"
OUT="/home/franco/projects/et-primer-mes/.docs/typecheck-228"
mkdir -p "$OUT"

if [ ! -x "$VUETSC" ]; then
  echo "typecheck-app: no existe $VUETSC (no se instala nada: anotarlo en el SUMMARY)"
  exit 3
fi

cd "$APP" || exit 3
timeout 600 "$VUETSC" --noEmit -p tsconfig.json > "$OUT/crudo.txt" 2>&1
grep 'error TS' "$OUT/crudo.txt" | sed -E 's/\([0-9]+,[0-9]+\)//' | LC_ALL=C sort > "$OUT/actual.txt"
TOTAL=$(wc -l < "$OUT/actual.txt" | tr -d ' ')

if [ "${1:-}" = "--base" ]; then
  cp "$OUT/actual.txt" "$BASE"
  echo "typecheck-app: base generada con $TOTAL errores previos en $BASE"
  exit 0
fi

if [ ! -f "$BASE" ]; then
  echo "typecheck-app: falta $BASE (la genera 228-01 con --base)"
  exit 3
fi

LC_ALL=C comm -13 "$BASE" "$OUT/actual.txt" > "$OUT/nuevos.txt"
NUEVOS=$(wc -l < "$OUT/nuevos.txt" | tr -d ' ')
echo "typecheck-app: $TOTAL errores, $NUEVOS nuevos contra la base"
if [ "$NUEVOS" != "0" ]; then
  cat "$OUT/nuevos.txt"
  exit 1
fi
exit 0
