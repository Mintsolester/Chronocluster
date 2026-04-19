/// <reference lib="webworker" />

import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type ForceLink,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum
} from "d3-force"

import type {
  DomainGravityMap,
  PageToWorkerMsg,
  SerialNode,
  WorkerToPageMsg
} from "./lib/types"

interface SimNode extends SimulationNodeDatum {
  id: string
  domain: string
  isOpen: boolean
}

type SimLink = SimulationLinkDatum<SimNode> & { id: string }

const ctx = self as unknown as DedicatedWorkerGlobalScope

const nodesById = new Map<string, SimNode>()
const edgesById = new Map<string, SimLink>()
let gravity: DomainGravityMap = {}
let simulation: Simulation<SimNode, SimLink> | null = null
let lastIdsSig = ""
let paused = false
let tickBudgetMs = 0
const TICK_MIN_INTERVAL_MS = 16

function post(msg: WorkerToPageMsg, transfer?: Transferable[]) {
  if (transfer) {
    ctx.postMessage(msg, transfer)
  } else {
    ctx.postMessage(msg)
  }
}

function ensureSimulation(): Simulation<SimNode, SimLink> {
  if (simulation) return simulation

  simulation = forceSimulation<SimNode, SimLink>([])
    .force(
      "link",
      forceLink<SimNode, SimLink>([])
        .id((d) => d.id)
        .distance(70)
        .strength(0.6)
    )
    .force("collide", forceCollide<SimNode>(22))
    .force("charge", forceManyBody<SimNode>().strength(-140).distanceMax(600))
    .force(
      "domainX",
      forceX<SimNode>((d) => gravity[d.domain]?.x ?? 0).strength(0.015)
    )
    .force(
      "domainY",
      forceY<SimNode>((d) => gravity[d.domain]?.y ?? 0).strength(0.015)
    )
    .alphaDecay(0.015)
    .alphaMin(0.002)
    .velocityDecay(0.35)
    .on("tick", emitTick)

  return simulation
}

function emitTick() {
  if (paused) return
  const now = performance.now()
  if (now - tickBudgetMs < TICK_MIN_INTERVAL_MS) return
  tickBudgetMs = now

  const ids = Array.from(nodesById.keys())
  const sig = ids.join("|")
  if (sig !== lastIdsSig) {
    lastIdsSig = sig
    post({ type: "ids", ids })
  }

  const buffer = new Float32Array(ids.length * 2)
  for (let i = 0; i < ids.length; i += 1) {
    const node = nodesById.get(ids[i])
    buffer[i * 2] = node?.x ?? 0
    buffer[i * 2 + 1] = node?.y ?? 0
  }
  post({ type: "tick", positions: buffer }, [buffer.buffer])
}

function rewireSimulation() {
  const sim = ensureSimulation()
  const nodeArr = Array.from(nodesById.values())
  const linkArr = Array.from(edgesById.values())

  sim.nodes(nodeArr)
  const linkForce = sim.force("link") as ForceLink<SimNode, SimLink> | undefined
  linkForce?.links(linkArr)
  sim.alpha(0.35).restart()
}

function seedPosition(node: SimNode, source: SerialNode) {
  if (typeof source.x === "number" && typeof source.y === "number") {
    node.x = source.x
    node.y = source.y
    return
  }
  const point = gravity[source.domain]
  if (point) {
    node.x = point.x + (Math.random() - 0.5) * 40
    node.y = point.y + (Math.random() - 0.5) * 40
    return
  }
  node.x = (Math.random() - 0.5) * 200
  node.y = (Math.random() - 0.5) * 200
}

ctx.addEventListener("message", (event: MessageEvent<PageToWorkerMsg>) => {
  const msg = event.data
  switch (msg.type) {
    case "setGravity": {
      gravity = msg.domainMap
      const sim = ensureSimulation()
      sim
        .force(
          "domainX",
          forceX<SimNode>((d) => gravity[d.domain]?.x ?? 0).strength(0.015)
        )
        .force(
          "domainY",
          forceY<SimNode>((d) => gravity[d.domain]?.y ?? 0).strength(0.015)
        )
      sim.alpha(0.25).restart()
      break
    }

    case "graphUpdate": {
      for (const id of msg.removedEdgeIds) edgesById.delete(id)
      for (const id of msg.removedNodeIds) nodesById.delete(id)

      for (const n of msg.addedNodes) {
        const node: SimNode = {
          id: n.id,
          domain: n.domain,
          isOpen: n.isOpen
        }
        seedPosition(node, n)
        nodesById.set(n.id, node)
      }

      for (const p of msg.patchedNodes) {
        const existing = nodesById.get(p.id)
        if (!existing) continue
        existing.domain = p.domain
        existing.isOpen = p.isOpen
      }

      for (const e of msg.addedEdges) {
        edgesById.set(e.id, {
          id: e.id,
          source: e.parentId,
          target: e.childId
        } as SimLink)
      }

      rewireSimulation()
      break
    }

    case "dragStart": {
      const node = nodesById.get(msg.id)
      if (!node) break
      node.fx = msg.x
      node.fy = msg.y
      simulation?.alphaTarget(0.3).restart()
      break
    }

    case "dragMove": {
      const node = nodesById.get(msg.id)
      if (!node) break
      node.fx = msg.x
      node.fy = msg.y
      break
    }

    case "dragEnd": {
      const node = nodesById.get(msg.id)
      if (!node) break
      node.fx = null
      node.fy = null
      simulation?.alphaTarget(0)
      break
    }

    case "pause": {
      paused = true
      simulation?.stop()
      break
    }

    case "resume": {
      paused = false
      simulation?.alpha(0.1).restart()
      break
    }
  }
})

