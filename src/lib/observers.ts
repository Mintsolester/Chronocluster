import { extractDomain } from "./db"
import type { ClusterEdge, ClusterNode, EdgeKind } from "./types"

export interface UpsertOps {
  nodes: ClusterNode[]
  edges: ClusterEdge[]
  patches: Array<{ id: string; patch: Partial<ClusterNode> }>
}

export interface ObserverContext {
  now: () => number
  lastNodeForTab: (tabId: number) => string | null
  uuid: () => string
}

export function buildNodeId(tabId: number, openedAt: number): string {
  return `tab_${tabId}_${openedAt}`
}

export function buildEdgeId(parentId: string, childId: string): string {
  return `${parentId}->${childId}`
}

function edgeKindFromTransition(transitionType: string | undefined): EdgeKind {
  switch (transitionType) {
    case "link":
      return "link"
    case "typed":
    case "generated":
    case "auto_bookmark":
      return "typed"
    case "form_submit":
      return "form"
    case "reload":
      return "reload"
    default:
      return "other"
  }
}

export function handleTabCreated(
  ctx: ObserverContext,
  tab: chrome.tabs.Tab
): UpsertOps {
  const now = ctx.now()
  const id = buildNodeId(tab.id ?? -1, now)
  const url = tab.pendingUrl ?? tab.url ?? "about:blank"

  const parentId =
    typeof tab.openerTabId === "number" ? ctx.lastNodeForTab(tab.openerTabId) : null

  const node: ClusterNode = {
    id,
    url,
    domain: extractDomain(url),
    title: tab.title ?? url,
    isOpen: true,
    openedAt: now,
    closedAt: null,
    parentId,
    lastTabId: tab.id ?? null,
    x: null,
    y: null
  }

  const edges: ClusterEdge[] = parentId
    ? [
        {
          id: buildEdgeId(parentId, id),
          parentId,
          childId: id,
          kind: "link",
          createdAt: now
        }
      ]
    : []

  return { nodes: [node], edges, patches: [] }
}

export function handleCreatedNavigationTarget(
  ctx: ObserverContext,
  details: chrome.webNavigation.WebNavigationSourceCallbackDetails & {
    url: string
    tabId: number
  }
): UpsertOps {
  const now = ctx.now()
  const id = buildNodeId(details.tabId, now)
  const parentId = ctx.lastNodeForTab(details.sourceTabId)

  const node: ClusterNode = {
    id,
    url: details.url,
    domain: extractDomain(details.url),
    title: details.url,
    isOpen: true,
    openedAt: now,
    closedAt: null,
    parentId,
    lastTabId: details.tabId,
    x: null,
    y: null
  }

  const edges: ClusterEdge[] = parentId
    ? [
        {
          id: buildEdgeId(parentId, id),
          parentId,
          childId: id,
          kind: "link",
          createdAt: now
        }
      ]
    : []

  return { nodes: [node], edges, patches: [] }
}

export function handleNavCommitted(
  ctx: ObserverContext,
  details: chrome.webNavigation.WebNavigationTransitionCallbackDetails
): UpsertOps | null {
  if (details.frameId !== 0) return null
  if (!details.url || details.url.startsWith("chrome://")) return null

  const now = ctx.now()
  const id = buildNodeId(details.tabId, now)
  const kind = edgeKindFromTransition(details.transitionType)

  const parentId =
    kind === "link" ? ctx.lastNodeForTab(details.tabId) : null

  const node: ClusterNode = {
    id,
    url: details.url,
    domain: extractDomain(details.url),
    title: details.url,
    isOpen: true,
    openedAt: now,
    closedAt: null,
    parentId,
    lastTabId: details.tabId,
    x: null,
    y: null
  }

  const edges: ClusterEdge[] = parentId
    ? [
        {
          id: buildEdgeId(parentId, id),
          parentId,
          childId: id,
          kind,
          createdAt: now
        }
      ]
    : []

  return { nodes: [node], edges, patches: [] }
}

export function handleTabUpdated(
  nodeId: string,
  changeInfo: chrome.tabs.TabChangeInfo
): UpsertOps {
  const patch: Partial<ClusterNode> = {}
  if (changeInfo.url) {
    patch.url = changeInfo.url
    patch.domain = extractDomain(changeInfo.url)
  }
  if (changeInfo.title) {
    patch.title = changeInfo.title
  }
  return { nodes: [], edges: [], patches: patch ? [{ id: nodeId, patch }] : [] }
}

export function handleTabRemoved(nodeId: string, now: number): UpsertOps {
  return {
    nodes: [],
    edges: [],
    patches: [
      {
        id: nodeId,
        patch: { isOpen: false, closedAt: now, lastTabId: null }
      }
    ]
  }
}
