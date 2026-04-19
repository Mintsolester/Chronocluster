import { useLiveQuery } from "dexie-react-hooks"
import { useEffect, useMemo, useRef } from "react"

import { db } from "../lib/db"
import { buildGravityMap } from "../lib/domainGravity"
import type {
  ClusterEdge,
  ClusterNode,
  PageToWorkerMsg,
  SerialEdge,
  SerialNode,
  WorkerToPageMsg
} from "../lib/types"
import { FluidGraph } from "../renderer"

interface UseGraphArgs {
  worker: Worker | null
  renderer: FluidGraph | null
}

interface GraphSnapshot {
  nodes: ClusterNode[]
  edges: ClusterEdge[]
}

function diffSnapshot(prev: GraphSnapshot | null, next: GraphSnapshot) {
  const addedNodes: SerialNode[] = []
  const removedNodeIds: string[] = []
  const patchedNodes: Pick<SerialNode, "id" | "domain" | "isOpen">[] = []
  const addedEdges: SerialEdge[] = []
  const removedEdgeIds: string[] = []

  const prevNodes = new Map(prev?.nodes.map((n) => [n.id, n]) ?? [])
  const prevEdges = new Map(prev?.edges.map((e) => [e.id, e]) ?? [])

  for (const n of next.nodes) {
    const before = prevNodes.get(n.id)
    if (!before) {
      addedNodes.push({
        id: n.id,
        domain: n.domain,
        x: n.x,
        y: n.y,
        isOpen: n.isOpen
      })
    } else if (before.domain !== n.domain || before.isOpen !== n.isOpen) {
      patchedNodes.push({ id: n.id, domain: n.domain, isOpen: n.isOpen })
    }
    prevNodes.delete(n.id)
  }
  for (const id of prevNodes.keys()) removedNodeIds.push(id)

  for (const e of next.edges) {
    if (!prevEdges.has(e.id)) {
      addedEdges.push({ id: e.id, parentId: e.parentId, childId: e.childId, kind: e.kind })
    }
    prevEdges.delete(e.id)
  }
  for (const id of prevEdges.keys()) removedEdgeIds.push(id)

  return { addedNodes, removedNodeIds, patchedNodes, addedEdges, removedEdgeIds }
}

export function useGraph({ worker, renderer }: UseGraphArgs) {
  const nodes = useLiveQuery(() => db.nodes.toArray(), [], [])
  const edges = useLiveQuery(() => db.edges.toArray(), [], [])
  const prevRef = useRef<GraphSnapshot | null>(null)
  const idsRef = useRef<string[]>([])

  const safeNodes: ClusterNode[] = useMemo(() => nodes ?? [], [nodes])
  const safeEdges: ClusterEdge[] = useMemo(() => edges ?? [], [edges])

  useEffect(() => {
    if (!worker) return
    const domains = new Set(safeNodes.map((n) => n.domain))
    const gravityMap = buildGravityMap(domains)
    const msg: PageToWorkerMsg = { type: "setGravity", domainMap: gravityMap }
    worker.postMessage(msg)
  }, [worker, safeNodes])

  useEffect(() => {
    if (!worker) return

    const next: GraphSnapshot = { nodes: safeNodes, edges: safeEdges }
    const diff = diffSnapshot(prevRef.current, next)
    prevRef.current = next

    if (
      diff.addedNodes.length === 0 &&
      diff.removedNodeIds.length === 0 &&
      diff.patchedNodes.length === 0 &&
      diff.addedEdges.length === 0 &&
      diff.removedEdgeIds.length === 0
    ) {
      return
    }

    const msg: PageToWorkerMsg = { type: "graphUpdate", ...diff }
    worker.postMessage(msg)

    if (renderer) {
      renderer.setGraphData(
        safeNodes.map((n) => ({
          id: n.id,
          title: n.title,
          domain: n.domain,
          isOpen: n.isOpen
        })),
        safeEdges.map((e) => ({
          id: e.id,
          parentId: e.parentId,
          childId: e.childId,
          kind: e.kind
        }))
      )
    }
  }, [worker, renderer, safeNodes, safeEdges])

  useEffect(() => {
    if (!worker || !renderer) return

    const onMessage = (event: MessageEvent<WorkerToPageMsg>) => {
      const msg = event.data
      if (msg.type === "ids") {
        idsRef.current = msg.ids
        renderer.setIds(msg.ids)
      } else if (msg.type === "tick") {
        renderer.applyTick(msg.positions)
      }
    }

    worker.addEventListener("message", onMessage)
    return () => worker.removeEventListener("message", onMessage)
  }, [worker, renderer])

  useEffect(() => {
    if (!renderer) return
    const interval = setInterval(async () => {
      const positions = renderer.getPositions()
      if (positions.size === 0) return
      const patches: Partial<ClusterNode>[] = []
      positions.forEach((p, id) => {
        patches.push({ id, x: p.x, y: p.y })
      })
      try {
        await db.transaction("rw", db.nodes, async () => {
          for (const patch of patches) {
            if (patch.id) {
              await db.nodes.update(patch.id, { x: patch.x, y: patch.y })
            }
          }
        })
      } catch {
        // ignore — positions will be re-saved on next tick
      }
    }, 5000)
    return () => clearInterval(interval)
  }, [renderer])

  return {
    nodeCount: safeNodes.length,
    edgeCount: safeEdges.length,
    openCount: safeNodes.filter((n) => n.isOpen).length,
    domainCount: new Set(safeNodes.map((n) => n.domain)).size
  }
}
