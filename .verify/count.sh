cd /home/user/wt/sp-8028; git add -N packages/ui/src/provider/card-ink.ts packages/ui/src/platform/modal.native.tsx
git diff --numstat $(git merge-base origin/main HEAD) -- packages harness | grep -vE "test\.|stories|\.md$|generated|\.json$|harness|/__|fixture" | awk '{a+=$1;d+=$2} END{print a,d,a+d}'
