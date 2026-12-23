#!/bin/bash
# run.sh <base-ref> <head-ref> <out-dir>: builds the review Storybooks of both refs, reads every pair in a browser, and prints what is lower than on the base and under the declared ratio.
# Env: CHROMIUM (path of a headless shell; unset = Playwright's own), PORT (6828), THEMES (space separated, see review/themes.ts), SCENES (csv of grounds, to read only those).
set -u
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(git -C "$HERE" rev-parse --show-toplevel)
MR=$(git -C "$REPO" rev-parse --short=8 "$1") || exit 1; HR=$(git -C "$REPO" rev-parse --short=8 "$2") || exit 1
mkdir -p "$3/sb"; O=$(cd "$3" && pwd); PORT=${PORT:-6828}; export BASE=http://127.0.0.1:$PORT
THEMES=${THEMES:-c-7 translucent-7 green-7 def translucent green}; CSV=${THEMES// /,}

tree() { # one checkout for each ref, with the scenes and the two Storybook configs copied in
  local t=$O/tree-$1
  [ -d "$t" ] || { git -C "$REPO" worktree add -q --detach "$t" "$1" && ( cd "$t" && pnpm install --frozen-lockfile --prefer-offline > "$O/install-$1.log" 2>&1 ); } || exit 1
  mkdir -p "$t/packages/ui/src/review" "$t/packages/ui/.storybook-lweb" "$t/packages/ui/.storybook-lnative"
  cp "$HERE"/review/* "$t/packages/ui/src/review/"; cp "$HERE"/storybook-web/* "$t/packages/ui/.storybook-lweb/"; cp "$HERE"/storybook-native/* "$t/packages/ui/.storybook-lnative/"
}
build() { [ -f "$O/sb/pairs-$1-$2/index.json" ] || ( cd "$O/tree-$1/packages/ui" && pnpm exec storybook build --disable-telemetry -c ".storybook-l$2" -o "$O/sb/pairs-$1-$2" > "$O/build-$1-$2.log" 2>&1 ); echo "build $1-$2 rc=$?"; }
for r in $MR $HR; do tree $r; for p in web native; do build $r $p; done; done

python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$O/sb" > /dev/null 2>&1 & SERVER=$!; trap 'kill $SERVER' EXIT; sleep 2
cd "$O/tree-$HR/packages/ui" || exit 1  # the readers load Playwright from here

if [ -z "${SCENES:-}" ]; then
  T=$(for t in $THEMES; do printf "%s,rthree:%s,rfour:%s,mine:%s,nb:%s,lk:%s,av:%s,msd:%s,fill:%s,page:%s," $t $t $t $t $t $t $t $t $t $t; done)
  node "$HERE/read/matrix.cjs" "${T%,}" web,native $MR,$HR "$O/pairs.jsonl" > "$O/pairs.log" 2>&1
  J=
  for t in $THEMES; do node "$HERE/read/tips.cjs" web tip-default,tip-dark,tip-light,tip-glass,itip-default,itip-dark,itip-light,itip-glass $t $MR $HR > "$O/tips-$t.txt" 2>&1 & J="$J $!"; done; wait $J
  for r in $MR $HR; do node "$HERE/read/menubar.cjs" $CSV $r "$O/mbs-$r.json" > "$O/mbs-$r.log" 2>&1; done
fi
for p in web native; do
  N=${N:-7} node "$HERE/read/grounds.cjs" $CSV $p $MR $HR "$O/gr-$p.jsonl" ${SCENES:-} > "$O/gr-$p.log" 2>&1
  echo "grounds $p: $(head -1 "$O/gr-$p.log"), read $(grep -c ' ok ' "$O/gr-$p.log"), threw $(grep -c FAIL "$O/gr-$p.log")"
  python3 "$HERE/read/compare-grounds.py" "$O/gr-$p.jsonl" $MR $HR 5000 > "$O/gr-$p.cmp"; head -2 "$O/gr-$p.cmp"
done
[ -n "${SCENES:-}" ] || python3 "$HERE/read/group.py" "$O" $MR $HR
