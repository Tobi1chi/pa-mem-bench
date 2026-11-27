// Fresh store (core + first N stream facts, local embeddings) for the agent spot-check.
// Usage: node build-db.ts <stress-data.json> <N> <out.db>
import { readFileSync, rmSync } from "node:fs";
import { PaMemory } from "../pa-bundle/pa-memory/index.ts";
import { makeDeps } from "./stress-scale.ts";
const [dataFile, n, out] = process.argv.slice(2);
const data = JSON.parse(readFileSync(dataFile, "utf8"));
for (const s of ["", "-wal", "-shm"]) rmSync(out + s, { force: true });
const mem = new PaMemory({ dbPath: out, ...makeDeps() });
for (const f of [...data.core, ...data.stream.slice(0, Number(n))]) mem.addFact(f);
console.log(out, "embedded", await mem.syncEmbeddings());
mem.close();
