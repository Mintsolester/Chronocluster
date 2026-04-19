export type EdgeKind = "link" | "typed" | "form" | "reload" | "other"

export interface ClusterNode {
  id: string
  url: string
  domain: string
  title: string
  isOpen: boolean
  openedAt: number
  closedAt: number | null
  parentId: string | null
  lastTabId: number | null
  x: number | null
  y: number | null
}

export interface ClusterEdge {
  id: string
  parentId: string
  childId: string
  kind: EdgeKind
  createdAt: number
}

export interface GravityPoint {
  x: number
  y: number
}

export type DomainGravityMap = Record<string, GravityPoint>

export interface SerialNode {
  id: string
  domain: string
  x: number | null
  y: number | null
  isOpen: boolean
}

export interface SerialEdge {
  id: string
  parentId: string
  childId: string
  kind: EdgeKind
}

export type PageToWorkerMsg =
  | {
      type: "graphUpdate"
      addedNodes: SerialNode[]
      removedNodeIds: string[]
      addedEdges: SerialEdge[]
      removedEdgeIds: string[]
      patchedNodes: Pick<SerialNode, "id" | "domain" | "isOpen">[]
    }
  | { type: "setGravity"; domainMap: DomainGravityMap }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "dragStart"; id: string; x: number; y: number }
  | { type: "dragMove"; id: string; x: number; y: number }
  | { type: "dragEnd"; id: string }

export type WorkerToPageMsg =
  | { type: "ids"; ids: string[] }
  | { type: "tick"; positions: Float32Array }
