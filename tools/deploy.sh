#!/usr/bin/env bash
# GitHub Pages 배포 도우미 (저장소가 이미 만들어져 있다는 전제)
#   사용법: tools/deploy.sh [owner/repo]
# gh 는 연결된 GitHub 자격증명으로 이미 로그인되어 있어야 합니다.
set -euo pipefail
REPO="${1:-ceoworks-24/hospital-management-study}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "==> push to github.com/$REPO (main)"
git branch -M main
git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$REPO.git"
git push -u origin main

echo "==> enable GitHub Pages (main / root)"
if ! gh api "repos/$REPO/pages" >/dev/null 2>&1; then
  gh api -X POST "repos/$REPO/pages" \
    -H "Accept: application/vnd.github+json" \
    -f "source[branch]=main" -f "source[path]=/"
else
  gh api -X PUT "repos/$REPO/pages" \
    -H "Accept: application/vnd.github+json" \
    -f "source[branch]=main" -f "source[path]=/"
fi

echo "==> wait for build"
for i in $(seq 1 30); do
  STATUS="$(gh api "repos/$REPO/pages" --jq '.status' 2>/dev/null || echo pending)"
  echo "   [$i] $STATUS"
  [ "$STATUS" = "built" ] && break
  sleep 10
done

echo "==> live URL: https://$(echo "$REPO" | cut -d/ -f1 | tr 'A-Z' 'a-z').github.io/$(echo "$REPO" | cut -d/ -f2)/"
echo "==> verify: python3 tools/verify_live.py"
