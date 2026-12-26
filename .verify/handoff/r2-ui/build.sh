R=/tmp/claude-0/s/872825280707/scratchpad/agent-d19/r2-ui
for c in "$@"; do cd $R/$c/packages/ui && mkdir -p out && cp -r $R/scratch/. out/
 NODE_OPTIONS=--max-old-space-size=4000 STORYBOOK_DISABLE_TELEMETRY=1 /home/user/future-pay/scripts/heavy.sh --need 4500 --max 3000 --wait 1500 -- npx storybook build -c out/cfg-native -o $R/sb/$c --quiet > $R/sb-$c.log 2>&1; echo "$c $?"
done
