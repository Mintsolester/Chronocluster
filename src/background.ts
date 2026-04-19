import { db } from "./lib/db"
import {
  handleCreatedNavigationTarget,
  handleNavCommitted,
  handleTabCreated,
  handleTabUpdated,
  type ObserverContext,
  type UpsertOps
} from "./lib/observers"

const LAST_NODE_KEY = "chronocluster.lastNodeByTab"
const TAB_TO_NODE_KEY = "chronocluster.nodeForTab"

interface TabToNodeMap {
  [tabId: string]: string
}

async function readTabNodeMap(): Promise<TabToNodeMap> {
  const stored = await chrome.storage.session.get(TAB_TO_NODE_KEY)
  return (stored[TAB_TO_NODE_KEY] as TabToNodeMap | undefined) ?? {}
}

async function writeTabNodeMap(map: TabToNodeMap): Promise<void> {
  await chrome.storage.session.set({ [TAB_TO_NODE_KEY]: map })
}

async function readLastMap(): Promise<TabToNodeMap> {
  const stored = await chrome.storage.session.get(LAST_NODE_KEY)
  return (stored[LAST_NODE_KEY] as TabToNodeMap | undefined) ?? {}
}

async function writeLastMap(map: TabToNodeMap): Promise<void> {
  await chrome.storage.session.set({ [LAST_NODE_KEY]: map })
}

function uuid(): string {
  return crypto.randomUUID()
}

async function buildContext(): Promise<ObserverContext & { lastMap: TabToNodeMap }> {
  const lastMap = await readLastMap()
  return {
    now: () => Date.now(),
    uuid,
    lastNodeForTab: (tabId: number) => lastMap[String(tabId)] ?? null,
    lastMap
  }
}

async function applyOps(
  ops: UpsertOps,
  activeTabId: number | null,
  latestNodeId: string | null
): Promise<void> {
  if (ops.nodes.length) {
    await db.nodes.bulkPut(ops.nodes)
  }
  if (ops.edges.length) {
    await db.edges.bulkPut(ops.edges)
  }
  for (const { id, patch } of ops.patches) {
    await db.nodes.update(id, patch)
  }

  if (activeTabId != null && latestNodeId) {
    const lastMap = await readLastMap()
    lastMap[String(activeTabId)] = latestNodeId
    await writeLastMap(lastMap)

    const tabMap = await readTabNodeMap()
    tabMap[String(activeTabId)] = latestNodeId
    await writeTabNodeMap(tabMap)
  }
}

chrome.tabs.onCreated.addListener(async (tab) => {
  if (tab.id == null) return
  const ctx = await buildContext()
  const ops = handleTabCreated(ctx, tab)
  const newId = ops.nodes[0]?.id ?? null
  await applyOps(ops, tab.id, newId)
})

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (!changeInfo.url && !changeInfo.title) return
  const tabMap = await readTabNodeMap()
  const nodeId = tabMap[String(tabId)]
  if (!nodeId) return
  const ops = handleTabUpdated(nodeId, changeInfo)
  await applyOps(ops, null, null)
})

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const tabMap = await readTabNodeMap()
  const nodeId = tabMap[String(tabId)]
  if (nodeId) {
    await db.transaction("rw", db.nodes, db.edges, async () => {
      await db.nodes.delete(nodeId)
      const related = await db.edges
        .where("parentId").equals(nodeId)
        .or("childId").equals(nodeId)
        .primaryKeys()
      if (related.length) await db.edges.bulkDelete(related)
    })
    delete tabMap[String(tabId)]
    await writeTabNodeMap(tabMap)
  }
  const lastMap = await readLastMap()
  delete lastMap[String(tabId)]
  await writeLastMap(lastMap)
})

chrome.webNavigation.onCreatedNavigationTarget.addListener(async (details) => {
  const ctx = await buildContext()
  const ops = handleCreatedNavigationTarget(ctx, {
    ...details,
    tabId: details.tabId,
    url: details.url,
    sourceTabId: details.sourceTabId
  })
  const newId = ops.nodes[0]?.id ?? null
  await applyOps(ops, details.tabId, newId)
})

chrome.webNavigation.onCommitted.addListener(async (details) => {
  const ctx = await buildContext()
  const ops = handleNavCommitted(ctx, details)
  if (!ops) return
  const newId = ops.nodes[0]?.id ?? null
  await applyOps(ops, details.tabId, newId)
})

chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL("index.html")
  const existing = await chrome.tabs.query({ url })
  if (existing.length) {
    const tab = existing[0]
    if (tab.id != null) {
      await chrome.tabs.update(tab.id, { active: true })
      if (tab.windowId != null) {
        await chrome.windows.update(tab.windowId, { focused: true })
      }
      return
    }
  }
  await chrome.tabs.create({ url })
})

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request?.type === "clearAll") {
    ;(async () => {
      try {
        await db.transaction("rw", db.nodes, db.edges, db.meta, async () => {
          await db.nodes.clear()
          await db.edges.clear()
          await db.meta.clear()
        })
        await chrome.storage.session.remove([LAST_NODE_KEY, TAB_TO_NODE_KEY])
        sendResponse({ ok: true })
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "unknown"
        })
      }
    })()
    return true
  }
  return false
})
