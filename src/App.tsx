import { useEffect, useMemo, useRef, useState } from "react"

import { useFps } from "./hooks/useFps"
import { useGraph } from "./hooks/useGraph"
import { db } from "./lib/db"
import { LOD_NODE_THRESHOLD } from "./lib/lod"
import { sendBg } from "./lib/messaging"
import {
  downloadSnapshot,
  exportSnapshot,
  importSnapshot
} from "./lib/snapshot"
import { FluidGraph } from "./renderer"

export function App() {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [renderer, setRenderer] = useState<FluidGraph | null>(null)
  const [worker, setWorker] = useState<Worker | null>(null)
  const fps = useFps()

  useEffect(() => {
    const container = stageRef.current
    if (!container) return

    let alive = true
    const g = new FluidGraph()
    const w = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module"
    })

    ;(async () => {
      await g.init(container)
      if (!alive) return
      g.setDragCallbacks({
        onDragStart: (id, x, y) => w.postMessage({ type: "dragStart", id, x, y }),
        onDragMove: (id, x, y) => w.postMessage({ type: "dragMove", id, x, y }),
        onDragEnd: (id) => w.postMessage({ type: "dragEnd", id })
      })
      setRenderer(g)
      setWorker(w)
    })()

    return () => {
      alive = false
      w.terminate()
      g.destroy()
    }
  }, [])

  const { nodeCount, edgeCount, openCount, domainCount } = useGraph({
    worker,
    renderer
  })

  const handleClear = async () => {
    if (!confirm("Clear all constellation history? This cannot be undone.")) return
    await sendBg({ type: "clearAll" })
  }

  const handleExport = async () => {
    const snap = await exportSnapshot()
    downloadSnapshot(snap)
  }

  const handleImport = async (file: File) => {
    try {
      const payload = JSON.parse(await file.text())
      await importSnapshot(payload)
    } catch (error) {
      alert(`Import failed: ${error instanceof Error ? error.message : error}`)
    }
  }

  const handleSeed = async () => {
    if (!import.meta.env.DEV) return
    const now = Date.now()
    const domains = [
      "example.com",
      "github.com",
      "wikipedia.org",
      "news.ycombinator.com"
    ]
    const batch = Array.from({ length: 500 }, (_, i) => ({
      id: `seed_${now}_${i}`,
      url: `https://${domains[i % domains.length]}/path/${i}`,
      domain: domains[i % domains.length],
      title: `Seed ${i}`,
      isOpen: i % 3 !== 0,
      openedAt: now - i * 1000,
      closedAt: i % 3 === 0 ? now - i * 500 : null,
      parentId: i > 0 ? `seed_${now}_${Math.max(0, i - 1 - (i % 17))}` : null,
      lastTabId: null,
      x: null,
      y: null
    }))
    await db.nodes.bulkPut(batch)
    const edges = batch
      .filter((n) => n.parentId)
      .map((n) => ({
        id: `${n.parentId}->${n.id}`,
        parentId: n.parentId as string,
        childId: n.id,
        kind: "link" as const,
        createdAt: now
      }))
    await db.edges.bulkPut(edges)
  }

  const lodActive = nodeCount > LOD_NODE_THRESHOLD
  const fpsClass = useMemo(() => {
    if (fps >= 55) return "accent"
    if (fps >= 30) return ""
    return "dim"
  }, [fps])

  return (
    <div className="app-shell">
      <div className="stage" ref={stageRef} />

      {nodeCount === 0 && (
        <div className="empty-state">
          <div className="beacon" />
          <h2>Awaiting signal</h2>
          <p>
            Open a few tabs, follow a link or two, and your browsing
            constellation will materialize here.
          </p>
        </div>
      )}

      <div className="hud">
        <div className="hud-brand">
          <h1>ChronoCluster</h1>
        </div>

        <div className="hud-section">
          <div className="hud-row">
            <span className="hud-row-label">Nodes</span>
            <span className="hud-row-value accent">{nodeCount}</span>
          </div>
          <div className="hud-row">
            <span className="hud-row-label">Open</span>
            <span className="hud-row-value">{openCount}</span>
          </div>
          <div className="hud-row">
            <span className="hud-row-label">Edges</span>
            <span className="hud-row-value dim">{edgeCount}</span>
          </div>
        </div>

        <div className="hud-section">
          <div className="hud-row">
            <span className="hud-row-label">FPS</span>
            <span className={`hud-row-value ${fpsClass}`}>{fps}</span>
          </div>
          <div className="hud-row">
            <span className="hud-row-label">LOD</span>
            <span
              className={`hud-row-value ${lodActive ? "lod-on" : "dim"}`}
            >
              {lodActive ? "active" : "standby"}
            </span>
          </div>
        </div>
      </div>

      <div className="toolbar">
        <div className="tb-zoom">
          <button
            className="tb-btn tb-icon-btn"
            onClick={() => renderer?.zoomBy(1.25)}
            title="Zoom in"
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            className="tb-btn tb-icon-btn"
            onClick={() => renderer?.zoomBy(0.8)}
            title="Zoom out"
            aria-label="Zoom out"
          >
            −
          </button>
          <button
            className="tb-btn tb-icon-btn"
            onClick={() => renderer?.zoomReset()}
            title="Reset view"
            aria-label="Reset view"
          >
            ⦿
          </button>
        </div>
        <button className="tb-btn" onClick={handleExport}>
          Export
        </button>
        <button
          className="tb-btn"
          onClick={() => fileInputRef.current?.click()}
        >
          Import
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          style={{ display: "none" }}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void handleImport(file)
            e.target.value = ""
          }}
        />
        {import.meta.env.DEV && (
          <button className="tb-btn dev" onClick={handleSeed}>
            Seed 500
          </button>
        )}
        <button className="tb-btn danger" onClick={handleClear}>
          Clear
        </button>
      </div>

      {nodeCount > 0 && (
        <div className="status-bar">
          <span>Tracking</span>
          <span className="accent">{nodeCount}</span>
          <span>nodes across</span>
          <span className="accent">{domainCount}</span>
          <span>domains</span>
          <span className="sep" />
          <span className="accent">{fps} fps</span>
        </div>
      )}
    </div>
  )
}
