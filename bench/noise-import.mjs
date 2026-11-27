// Work-noise import (used by run-noise.mjs): reads the session logs noise-gen.mjs left in its generator homes and
// hands the first K of them (by creation time, all projects interleaved) to an arm.
//   world: the session directories are copied into the arm's home under her room's cwd and added to her room's
//          workspace, as if those chats had happened there; dsh-world archives them on its next start (catch-up)
//          from the logs themselves: same records, times and turn structure it would have kept live.
//   pa:    each session becomes the two day-log lines the pa bench plugin writes at turn end (the user's text and
//          the last assistant text), for the nightly Dreaming run.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { zstdDecompressSync } from 'node:zlib'

const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
/** A session log is a run of zstd frames (one per flush), each holding whole JSONL lines. */
export function readSessionLog(file) {
  const buf = readFileSync(file)
  const starts = []
  for (let i = buf.indexOf(MAGIC); i >= 0; i = buf.indexOf(MAGIC, i + 4)) starts.push(i)
  const parts = []
  for (let k = 0; k < starts.length; k++) {
    // A magic number can also occur inside compressed data: a slice that fails to decode is glued to the next one.
    let end = k + 1
    for (; ; end++) {
      try { parts.push(zstdDecompressSync(buf.subarray(starts[k], starts[end] ?? buf.length)).toString()); break } catch (err) {
        if (end >= starts.length) throw err
      }
    }
    k = end - 1
  }
  return parts.join('').split('\n').filter(Boolean).map((l) => JSON.parse(l))
}

export function poolSessions(genHomes) {
  const out = []
  for (const home of genHomes) {
    const root = join(home, 'sessions')
    if (!existsSync(root)) continue
    for (const cwdDir of readdirSync(root)) for (const id of readdirSync(join(root, cwdDir))) {
      const dir = join(root, cwdDir, id)
      const events = readSessionLog(join(dir, 'session.v4.jsonl.zstd'))
      const header = events[0]
      if (header?.type !== 'session' || header.delegationDepth) continue
      out.push({ id, cwdDir, dir, createdAt: header.createdAt, events, home })
    }
  }
  return out.sort((a, b) => a.createdAt - b.createdAt)
}

export function importWorld(sessions, targetHome) {
  const reg = join(targetHome, 'storages', 'workspace.json')
  const ws = JSON.parse(readFileSync(reg, 'utf8'))
  const room = Object.values(ws.tables.workspaces).find((w) => w.path === '/opt/app/home/worlds/default/room')
  if (!room) throw new Error('room workspace missing in ' + reg)
  for (const s of sessions) {
    const dest = join(targetHome, 'sessions', s.cwdDir, s.id)
    if (existsSync(dest)) throw new Error('already imported: ' + s.id)
    mkdirSync(dest, { recursive: true })
    cpSync(join(s.dir, 'session.v4.jsonl.zstd'), join(dest, 'session.v4.jsonl.zstd'))
    if (!room.sessionIds.includes(s.id)) room.sessionIds.push(s.id)
  }
  writeFileSync(reg, JSON.stringify(ws, null, 2))
}

const textOf = (content) => (content ?? []).filter((b) => b.type === 'text' && b.text).map((b) => b.text).join('').trim()
export function dayLogEntries(s) {
  const user = s.events.filter((e) => e.type === 'user/message' && e.data?.source?.kind === 'user').map((e) => textOf(e.data.content)).filter(Boolean).join('\n')
  const assistant = s.events.filter((e) => e.type === 'assistant/message').map((e) => textOf(e.data?.message?.content)).filter(Boolean).at(-1) ?? ''
  const end = s.events.findLast((e) => e.type === 'turn/end') ?? s.events.at(-1)
  const ts = new Date(end.time ?? s.createdAt).toISOString()
  const sid = s.id
  if (!user) return []
  return [
    { id: `${sid}:u`, ts, role: 'user', source: `dsh:${sid}`, trust: 'user', text: user },
    ...(assistant ? [{ id: `${sid}:a`, ts, role: 'assistant', source: `dsh:${sid}`, trust: 'system', text: assistant }] : []),
  ]
}
