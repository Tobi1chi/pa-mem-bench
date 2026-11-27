// Show what a sandboxed agent can see (paths, env names, key-like strings). Prints no values.
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { ROOT, sandboxArgs } from './sandbox.mjs'
const o = { home: join(ROOT, 'sbx-homes', 'scen'), dbDir: join(ROOT, 'sbx-data', 'check'), wsDir: join(ROOT, 'sbx-data', 'check-ws'), env: {} }
const cmd = `echo "pwd=$(pwd)"; echo "home:"; ls -A /home /home/user; echo "opt/app:"; ls -A /opt/app; echo "var/lib/pa:"; ls -A /var/lib/pa;
ls ${process.env.HOME} 2>&1 | head -2; echo "env names: $(env | cut -d= -f1 | sort | tr '\\n' ' ')";
echo "keylike in env: $(env | grep -cE 'sk-[A-Za-z0-9]{16,}')"; echo "keylike in visible files: $(grep -rlE 'sk-[A-Za-z0-9]{16,}' /opt/app/home /opt/app/pa-bundle /var/lib/pa /work /etc 2>/dev/null | wc -l)";
getent hosts api.deepseek.com >/dev/null && echo dns_ok; curl -s -o /dev/null -w "relay=%{http_code}\\n" http://127.0.0.1:18893/_case -X POST -d '{"id":"check"}'`
const r = spawnSync('bwrap', [...sandboxArgs(o), 'bash', '-c', cmd], { encoding: 'utf8' })
console.log(r.stdout, r.stderr)
