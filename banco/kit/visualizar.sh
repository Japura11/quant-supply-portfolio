#!/usr/bin/env bash
# Construye y revisa la explicación Visualize de un método: bash banco/kit/visualizar.sh DS-02
set -e
cd "$(dirname "$0")/.."; V="${VISUALIZE_SKILL:-$HOME/.claude/skills/visualize}"
node kit/visualize.mjs "$1"
node "$V/scripts/check-studio.mjs" "reportes/$1/visualize.html" --fast --shots "${2:-_tomas/$1}"
