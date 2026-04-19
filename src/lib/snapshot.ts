import { db } from "./db"
import type { ClusterEdge, ClusterNode } from "./types"

export interface ChronoSnapshot {
  version: 1
  exportedAt: number
  nodes: ClusterNode[]
  edges: ClusterEdge[]
}

export async function exportSnapshot(): Promise<ChronoSnapshot> {
  const [nodes, edges] = await Promise.all([db.nodes.toArray(), db.edges.toArray()])
  return { version: 1, exportedAt: Date.now(), nodes, edges }
}

export async function importSnapshot(payload: unknown): Promise<void> {
  if (!payload || typeof payload !== "object") {
    throw new Error("Invalid snapshot: not an object")
  }
  const snap = payload as Partial<ChronoSnapshot>
  if (snap.version !== 1) {
    throw new Error(`Unsupported snapshot version: ${String(snap.version)}`)
  }
  const nodes = Array.isArray(snap.nodes) ? snap.nodes : []
  const edges = Array.isArray(snap.edges) ? snap.edges : []

  await db.transaction("rw", db.nodes, db.edges, async () => {
    if (nodes.length) await db.nodes.bulkPut(nodes)
    if (edges.length) await db.edges.bulkPut(edges)
  })
}

export function downloadSnapshot(snapshot: ChronoSnapshot, filename = "chronocluster.json") {
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
