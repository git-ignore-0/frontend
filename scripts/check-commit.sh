#!/usr/bin/env bash
set -euo pipefail

# Check the files that will be pushed even when the working tree has other edits.
snapshot=$(mktemp -d)
trap 'rm -rf -- "$snapshot"' EXIT
git archive HEAD | tar -x -C "$snapshot"
ln -s "$PWD/node_modules" "$snapshot/node_modules"
cd "$snapshot"
npm run format:check:code
npm run format:check:docs
npm run lint:ci
