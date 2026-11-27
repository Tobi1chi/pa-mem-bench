// Bench runner for dsh-world: the headless one-shot driver (dsh-headless `run`) with the desktop host's order of
// events. The desktop app first creates a chat in a workspace under an agent preset (sessionController.create:
// agents.createSession + workspace.attachSession) and only then sends the message; dsh-world counts a session as
// hers only when both are already true at turn start. The headless runner creates and sends in one go and records
// neither, so this runner creates the Agent in her room, records the preset selection (`agent-preset/selected`, as
// dsh-subagent does for children; no preset plugins are mounted, so the tool set is the headless one) and the
// workspace membership, flushes, and then sends the task. Output is the same --json stream as dsh-headless.
import { randomUUID } from 'node:crypto'
import z from '@deepseek-ai/schemastery'
import { installModelSelection } from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionSeq } from '@deepseek-ai/dsh-session'

const headlessLib = '/opt/app/node_modules/@deepseek-ai/dsh-headless/lib/'
const { readdirSync } = await import('node:fs')
const jsonStream = readdirSync(headlessLib).find((f) => f.startsWith('json-stream-') && f.endsWith('.js'))
const { n: projectJsonRun, t: boundJsonLine } = await import(headlessLib + jsonStream)

export const name = 'world-bench-runner'
export const inject = ['agentDefaultModel', 'agents', 'sessions', 'workspaceRegistry']
export const Config = z.object({
  task: z.string(),
  json: z.boolean(),
  room: z.string().required(),
  preset: z.string().default('standard'),
})

function summarize(session, firstSeq) {
  let started = false, text = '', reason
  for (let seq = firstSeq; seq < session.seq; seq++) {
    const event = session.eventAt(SessionSeq(seq))
    if (event?.type === 'turn/start') { started = true; reason = undefined; continue }
    if (!started || !event) continue
    if (event.type === 'assistant/message') {
      const joined = event.data.message.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
      if (joined !== '') text = joined
    }
    if (event.type === 'turn/end') reason = event.data.reason
  }
  return { text, reason }
}

async function run(ctx, config, io) {
  await ctx.get('loader')?.await()
  const agents = ctx.get('agents'), sessions = ctx.get('sessions'), defaultModel = ctx.get('agentDefaultModel')
  const task = config.task
  if (!task || task.trim() === '') throw new Error('a task is required')
  const selection = defaultModel.currentSelection()
  const { agent } = await agents.create({
    sessionId: `session-${randomUUID()}`,
    meta: { cwd: config.room },
    agentOptions: { ...selection },
    setup: (agentCtx) => { installModelSelection(agentCtx) },
  })
  await agent.whenIdle()
  // What sessionController.create records before the first message: the preset, then workspace membership.
  agent.session.append('agent-preset/selected', { agentPreset: config.preset })
  await sessions.flush(agent.session)
  const workspace = await ctx.workspaceRegistry.create(config.room)
  await workspace.attachSession(agent.id)
  const firstSeq = agent.session.seq
  const projection = config.json ? projectJsonRun(ctx, agent, io.stdout, { cwd: config.room }) : undefined
  let failure
  const stopErrors = ctx.on('agent/error', ({ agent: subject, error }) => { if (subject === agent) failure = { error, atOffset: agent.session.seq } })
  const stopTerminals = ctx.on('session/event', (session, event) => {
    if (session === agent.session && event.type === 'turn/end' && failure !== undefined && event.seq >= failure.atOffset) failure = undefined
  })
  try {
    agent.followup(createUserMessage({ content: [{ type: 'text', text: task }], source: { kind: 'user' } }))
    const subagents = ctx.get('subagents')
    while (true) {
      await agent.whenIdle()
      const idleSeq = agent.session.seq
      if (!(await subagents?.waitForTreeWork(agent)) && agent.status === 'idle' && agent.session.seq === idleSeq) break
    }
    await sessions.flush(agent.session)
    if (failure !== undefined) throw failure.error
    const outcome = summarize(agent.session, firstSeq)
    if (projection === undefined) io.stdout.write(outcome.text + '\n')
    else projection.finish(outcome.text, outcome.reason)
    if (outcome.reason?.kind === 'error') io.stderr.write(`dsh: ${outcome.reason.error.code}: ${outcome.reason.error.message}\n`)
    io.exit(outcome.reason?.kind === 'completed' ? 0 : 1)
  } finally {
    stopErrors(); stopTerminals(); projection?.dispose()
  }
}

export function apply(ctx, config) {
  const exit = ctx.get('appExit')
  const io = { stdout: process.stdout, stderr: process.stderr, exit }
  run(ctx, config, io).catch((error) => {
    const message = error instanceof Error ? error.message : String(error)
    if (config.json) io.stdout.write(`${boundJsonLine({ type: 'error', message })}\n`)
    io.stderr.write(`dsh: ${message}\n`)
    io.exit(1)
  })
}
