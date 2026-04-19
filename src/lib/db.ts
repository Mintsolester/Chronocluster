import Dexie, { type Table } from "dexie"

import type { ClusterEdge, ClusterNode } from "./types"

interface MetaRecord {
  key: string
  value: string
}

export class ChronoDatabase extends Dexie {
  nodes!: Table<ClusterNode, string>
  edges!: Table<ClusterEdge, string>
  meta!: Table<MetaRecord, string>

  constructor() {
    super("ChronoClusterGraph")

    this.version(1).stores({
      nodes: "id, domain, isOpen, parentId, closedAt",
      edges: "id, parentId, childId",
      meta: "key"
    })
  }
}

export const db = new ChronoDatabase()

export function extractDomain(url: string): string {
  try {
    const host = new URL(url).hostname
    const parts = host.split(".").filter(Boolean)
    if (parts.length <= 2) return host
    return parts.slice(-2).join(".")
  } catch {
    return "unknown"
  }
}

export async function getMeta(key: string): Promise<string | null> {
  const row = await db.meta.get(key)
  return row?.value ?? null
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value })
}

export async function clearHistory(): Promise<void> {
  await db.transaction("rw", db.nodes, db.edges, db.meta, async () => {
    await db.nodes.clear()
    await db.edges.clear()
    await db.meta.clear()
  })
}
