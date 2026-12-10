#!/usr/bin/env bash
# Manual-only LIVE collection: background provider workflows must never
# acquire live standings. Keep this compatibility hook for existing jobs.
set -euo pipefail
echo 'AOT_LIVE_PRIORITY manual-only; no API request'
