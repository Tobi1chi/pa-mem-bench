// Run one DSH headless turn inside bubblewrap. The agent sees only:
//   /opt/node (node), /opt/app/{node_modules,pa-bundle} read-only, /opt/app/home (DSH_HOME),
//   /var/lib/pa (its own memory DB + day log), /work (empty case workspace), tmpfs /home and /tmp.
// No bench files, no .env, no other systems' data; API keys are dummies (local relays add the real ones).
import { spawn } from 'node:child_process'
import { join } from 'node:path'

const H = process.env.HOME
export const ROOT = process.env.PA_BENCH_ROOT ?? join(import.meta.dirname, '..')

/**
 * @param {{query: string, home: string, dbDir?: string, wsDir: string, env: Record<string,string>, timeoutMs?: number,
 *   binds?: Array<[string, string, ('ro'|'rw')?]>, dshArgs?: string[], bundle?: string}} o
 *   dbDir: pa's data dir (/var/lib/pa); binds: extra mounts for other systems (data dirs, patch files);
 *   dshArgs: extra DSH CLI args (e.g. --patch /opt/app/bench/prime-bench.yml).
 *   keepSessions: leave the home's sessions/ visible (dsh-world reads its own earlier sessions); chdir: working dir
 *   inside the sandbox instead of /work (dsh-world only counts sessions run in its room).
 */
export function sandboxArgs(o) {
  const env = {
    PATH: '/opt/node/bin:/usr/local/bin:/usr/bin:/bin', HOME: '/home/user', LANG: 'C.UTF-8', TZ: 'Asia/Shanghai',
    DSH_HOME: '/opt/app/home', DSH_TELEMETRY_DISABLED: '1',
    DEEPSEEK_API_KEY: 'sandbox-dummy', BAILIAN_API_KEY: 'sandbox-dummy',
    PA_MEMORY_DB: '/var/lib/pa/mem.db', PA_DAYLOG: '/var/lib/pa/day.jsonl',
    ...o.env,
  }
  const args = [
    '--die-with-parent', '--unshare-pid', '--unshare-ipc', '--unshare-uts',
    '--ro-bind', '/usr', '/usr', '--symlink', 'usr/lib', '/lib', '--symlink', 'usr/lib64', '/lib64',
    '--symlink', 'usr/bin', '/bin', '--symlink', 'usr/sbin', '/sbin',
    '--ro-bind', '/etc', '/etc', '--ro-bind-try', '/run/systemd/resolve', '/run/systemd/resolve',
    '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--tmpfs', '/home', '--dir', '/home/user',
    '--ro-bind', process.env.PA_NODE_DIR ?? join(process.execPath, '../..'), '/opt/node',
    '--ro-bind', join(ROOT, 'node_modules'), '/opt/app/node_modules',
    // bundle: alternative pa-bundle dir (e.g. pa-bundle-old, a frozen copy for before/after A/B).
    '--ro-bind', o.bundle ?? join(ROOT, 'pa-bundle'), '/opt/app/pa-bundle',
    '--bind', o.home, '/opt/app/home',
    // Earlier cases' DSH sessions stay out of view (a base-arm agent read them in the dev40 run).
    ...(o.keepSessions ? [] : ['--tmpfs', '/opt/app/home/sessions']),
    ...(o.dbDir ? ['--bind', o.dbDir, '/var/lib/pa'] : []),
    ...(o.binds ?? []).flatMap(([src, dest, mode]) => [mode === 'ro' ? '--ro-bind' : '--bind', src, dest]),
    '--bind', o.wsDir, '/work', '--chdir', o.chdir ?? '/work',
    '--clearenv', ...Object.entries(env).flatMap(([k, v]) => ['--setenv', k, String(v)]),
  ]
  return args
}

export function runTurn(o) {
  const args = [...sandboxArgs(o), '/opt/node/bin/node', '/opt/app/node_modules/@deepseek-ai/dsh/lib/bin.js', '--profile', 'headless', ...(o.dshArgs ?? []), '--json', o.query]
  return new Promise((resolve) => {
    const t0 = Date.now()
    const events = []
    const child = spawn('bwrap', args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let buf = ''
    child.stdout.on('data', (d) => {
      buf += d.toString()
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i)
        buf = buf.slice(i + 1)
        if (!line.trim()) continue
        try { events.push({ t: Date.now(), ...JSON.parse(line) }) } catch { events.push({ t: Date.now(), raw: line }) }
      }
    })
    let stderr = ''
    child.stderr.on('data', (d) => { stderr += d.toString() })
    const timer = setTimeout(() => child.kill('SIGTERM'), o.timeoutMs ?? 240_000)
    child.on('exit', (code) => {
      clearTimeout(timer)
      const final = events.find((e) => e.type === 'final')
      resolve({ code, t0, tExit: Date.now(), events, stderr: stderr.slice(-4000), answer: final?.text ?? null })
    })
  })
}

export async function setCase(ports, id) {
  // connection: close + retry: back-to-back calls ~5 s apart race the server's keep-alive timeout ("other side closed").
  for (const p of ports) {
    for (let i = 0; ; i++) {
      try {
        await fetch(`http://127.0.0.1:${p}/_case`, { method: 'POST', headers: { connection: 'close' }, body: JSON.stringify({ id }) })
        break
      } catch (err) {
        if (i >= 3) throw err
        await new Promise((r) => setTimeout(r, 300))
      }
    }
  }
}
