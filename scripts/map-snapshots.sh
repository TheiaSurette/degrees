#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

# Default to comparisons even when additional Playwright arguments are passed.
set -- --update-snapshots=none "$@"

# Use the same Linux/amd64 system fonts and browser dependencies in CI and
# when maintaining baselines. Playwright installs Chromium from the lockfile.
image=mcr.microsoft.com/playwright:v1.60.0-noble@sha256:83192064c7510f7ee73dd63dc5f22a5e01a92c81a2e6a9c715d9e3fe55471fd9
docker run --rm --init --ipc=host --platform linux/amd64 \
  --user "$(id -u):$(id -g)" \
  --mount "type=bind,source=$(pwd),target=/workspace" \
  --tmpfs /workspace/node_modules:exec,mode=1777 \
  --workdir /workspace \
  --env HOME=/tmp \
  --env PLAYWRIGHT_BROWSERS_PATH=/tmp/degrees-browsers \
  --env DEGREES_MAP_VISUAL_TESTS=1 \
  "$image" sh -eu -c '
    npx --yes pnpm@10.12.1 install --frozen-lockfile
    npx --yes pnpm@10.12.1 exec playwright install chromium
    npx --yes pnpm@10.12.1 exec playwright test tests/map-visual.spec.ts "$@"
  ' map-snapshots "$@"
