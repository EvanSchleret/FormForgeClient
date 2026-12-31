#!/usr/bin/env bash
set -euo pipefail

npm install -g "npm@^11.21.0"
hash -r
npm --version
