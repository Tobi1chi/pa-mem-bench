#!/usr/bin/env bash
# dsh-world 0.8.5 sandbox home: dsh-base + dsh-headless + dsh-world, workspace registry added (headless lacks it),
# headless-runner replaced by world-bench-runner (creates the chat in her room under her preset, then sends, as the
# desktop app does), life line / update check / toast / channels off, world started via world.json.
# Agent model: gpt-6-luna through llm-pi-ai's openai route, pointed at the key-injecting relay ($OPENAI_BASE_URL,
# e.g. http://127.0.0.1:18995/v1); reasoning effort $AGENT_EFFORT (default low).
# Usage: world-setup.sh <home> [memoryTurns]
ROOT=${PA_BENCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}; NODE_DIR=${PA_NODE_DIR:-$HOME/.local/node}
set -e
H=${1:?home}; TURNS=${2:-200}
P=$H/profiles/headless
rm -rf "$H"; mkdir -p "$P/node_modules" "$H/sessions" "$H/worlds/default/room"
tar xzf $ROOT/bench/dsh-world-0.8.5.tgz -C "$P/node_modules" && mv "$P/node_modules/package" "$P/node_modules/dsh-world"
cp -r $ROOT/bench/world-bench-runner "$P/node_modules/world-bench-runner"
cat > "$P/package.json" <<'J'
{ "name": "dsh-profile-headless", "private": true, "dependencies": { "dsh-world": "0.8.5" },
  "dsh": { "profile": { "bundles": ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-headless", "dsh-world"] } } }
J
printf '[]\n' > "$P/cordis.yml"
cat > "$P/cordis.patch.yml" <<'Y'
# Host pieces the desktop app has and headless lacks: the workspace registry (dsh-world counts sessions in her
# room's workspace) and a runner that opens the chat the way the desktop does before sending the task.
- id: headless-runner
  disabled: true
- insert:
    - id: workspace
      name: '@deepseek-ai/dsh-workspace'
    - id: world-bench-runner
      name: world-bench-runner
      inject: [headlessStartup]
      config:
        task: !!js ctx.headlessStartup.task
        json: !!js ctx.headlessStartup.json
        room: /opt/app/home/worlds/default/room
        preset: !!js process.env.WORLD_PRESET ?? 'standard'
- id: llm-pi-ai
  config:
    providers:
      openai:
        apiKeyEnv: OPENAI_API_KEY
        baseURL: !!js process.env.OPENAI_BASE_URL
- id: agent-default-model
  config:
    provider: openai
    model: gpt-6-luna
    reasoningEffort: !!js process.env.AGENT_EFFORT ?? 'low'
- id: dsh-world
  config:
    worldId: default
    timeZone: Asia/Shanghai
    agentPreset: !!js process.env.WORLD_PRESET ?? 'standard'
    life: false
    updateCheck: false
    replaceCompaction: false
    toast: false
    bridge: false
    wechat: false
Y
printf '{\n  "running": true,\n  "memoryTurns": %s\n}\n' "$TURNS" > "$H/worlds/default/world.json"
find "$H" -maxdepth 4 | head -20
