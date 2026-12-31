#!/bin/sh
# Talks to the finished image the way Claude Code starts it. Needs only Docker.
set -eu
image=${1:-dsgn-mcp:latest}
work=$(mktemp -d)
name="dsgn-image-test-$$"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true; rm -rf "$work"' EXIT
fail() { echo "FAIL: $1" >&2; cat "$work/err" >&2; exit 1; }
mkdir "$work/project"

{
  echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"image-test","version":"0"}}}'
  echo '{"jsonrpc":"2.0","method":"notifications/initialized"}'
  echo '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"create_design","arguments":{"file":"ui/app.dsgn","name":"App","viewport":{"width":1280,"height":720}}}}'
  sleep 3
} | (cd "$work/project" && timeout 30 docker run -i --rm --name "$name" --network none --user "$(id -u):$(id -g)" \
      -v .:/workspace -w /workspace "$image" >"$work/out" 2>"$work/err") || fail "the server did not stop cleanly when the connection closed"

made="$work/project/ui/app.dsgn"
[ -f "$made" ] || fail "create_design made no file"
[ "$(stat -c %u:%g "$made")" = "$(id -u):$(id -g)" ] || fail "the file belongs to someone else"
[ "$(grep -c '"id":2' "$work/out")" = 1 ] || fail "no answer to create_design"
! grep -qv '^{"' "$work/out" || fail "stdout has something other than MCP messages"
! grep -q '/workspace' "$work/out" || fail "an answer shows a path inside the container"
echo "Image test passed: $image"
