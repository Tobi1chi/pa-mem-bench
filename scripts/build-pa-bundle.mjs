// Builds <bench root>/pa-bundle from a pa-mem checkout: pa-mem's packed DSH bundle (plugin, Dreaming CLI, vendored
// core + providers) with the bench's patch (bench/pa-bundle.patch.yml), plus pa-memory/ re-export shims so the
// bench tools that import the pre-split single-module layout (pa-bundle/pa-memory/*.ts) keep working.
// Usage: node scripts/build-pa-bundle.mjs <pa-mem checkout> [outDir=pa-bundle]
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const paMem = process.argv[2]
if (!paMem) { console.error('usage: build-pa-bundle.mjs <pa-mem checkout> [outDir]'); process.exit(2) }
const out = resolve(process.argv[3] ?? join(root, 'pa-bundle'))
execFileSync(process.execPath, [join(resolve(paMem), 'scripts/pack-dsh-bundle.mjs'), out,
  `--patch=${join(root, 'bench/pa-bundle.patch.yml')}`, '--name=pa-memory-bench-bundle'], { stdio: 'inherit' })
const shim = join(out, 'pa-memory')
mkdirSync(shim, { recursive: true })
const files = {
  'index.ts': 'export * from "../core/index.ts";\nexport * from "../providers/index.ts";\nexport * from "../prestep.ts";\n',
  'bailian.ts': 'export * from "../providers/index.ts";\n',
  'plugin.ts': 'export * from "../core/tools.ts";\nexport * from "../prestep.ts";\n',
}
for (const m of ['types', 'schema', 'text', 'correction', 'dream-guards', 'dreaming', 'memory', 'rerank-profile', 'planner']) {
  files[`${m}.ts`] = `export * from "../core/${m}.ts";\n`
}
for (const [f, code] of Object.entries(files)) writeFileSync(join(shim, f), code)
console.log(`bench pa-bundle -> ${out} (with pa-memory/ shims)`)
