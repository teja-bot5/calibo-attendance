#!/usr/bin/env bash
# One-time setup: installs the design skills into this project's .claude/skills for Claude Code.
# Run from the repo root:  bash scripts/setup-skills.sh
set -e
npx -y skills add pbakaus/impeccable --agent claude-code -y
npx -y skills add heydamir/unslop --agent claude-code -y
npx -y skills add emilkowalski/skill --agent claude-code -y
npx -y skills add vercel-labs/agent-skills --skill web-design-guidelines --agent claude-code -y
npx -y skills add nutlope/hallmark --agent claude-code -y
npx -y skills add Leonxlnx/taste-skill --agent claude-code -y
# Playwright for render checks (unslop + impeccable use it)
(cd frontend && npm i -D playwright && npx playwright install chromium)
echo "Skills installed. In Claude Code also run: /plugin install 21st  (component search)"
