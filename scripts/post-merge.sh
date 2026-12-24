#!/bin/bash
set -e
export CI=true
pnpm install --frozen-lockfile
pnpm run db:migrate
