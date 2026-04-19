import { Viewport } from "pixi-viewport"
import { Application, Container, Graphics, Text, TextStyle, type FederatedPointerEvent } from "pixi.js"

import { radiusFor, shouldHideLabels } from "./lib/lod"
import type { EdgeKind } from "./lib/types"

interface RenderNode {
  id: string
  title: string
  domain: string
  isOpen: boolean
}

interface RenderEdge {
  id: string
  parentId: string
  childId: string
  kind: EdgeKind
}

interface SpriteEntry {
  container: Container
  disc: Graphics
  label: Text | null
  node: RenderNode
}

export interface DragCallbacks {
  onDragStart: (id: string, x: number, y: number) => void
  onDragMove: (id: string, x: number, y: number) => void
  onDragEnd: (id: string) => void
}

const NODE_OPEN = 0xdcddde
const NODE_CLOSED = 0x4a4a4a
const ACCENT = 0xa78bfa
const LABEL_FILL = 0xb3b3b3

interface EdgeStyle {
  color: number
  alpha: number
  width: number
  dash: [number, number] | null
}

const EDGE_STYLES: Record<EdgeKind, EdgeStyle> = {
  link:   { color: 0x7a7b7d, alpha: 0.85, width: 1.2, dash: null },
  typed:  { color: 0x7a7b7d, alpha: 0.85, width: 1.2, dash: [6, 4] },
  form:   { color: 0x7a7b7d, alpha: 0.85, width: 1.2, dash: [2, 3] },
  reload: { color: 0x5a5a5c, alpha: 0.55, width: 1,   dash: [1, 3] },
  other:  { color: 0x5a5a5c, alpha: 0.55, width: 1,   dash: null }
}

const ARROW_LEN = 7
const ARROW_WIDTH = 4

const LABEL_STYLE = new TextStyle({
  fill: LABEL_FILL,
  fontSize: 11,
  fontFamily: "system-ui, sans-serif"
})

export class FluidGraph {
  app = new Application()
  viewport!: Viewport
  private linksLayer = new Graphics()
  private nodesLayer = new Container()
  private sprites = new Map<string, SpriteEntry>()
  private positions = new Map<string, { x: number; y: number }>()
  private ids: string[] = []
  private nodeData = new Map<string, RenderNode>()
  private edgeData: RenderEdge[] = []
  private hoverId: string | null = null
  private dragId: string | null = null
  private dragCallbacks: DragCallbacks | null = null

  async init(container: HTMLElement) {
    await this.app.init({
      resizeTo: container,
      antialias: true,
      backgroundAlpha: 0,
      autoDensity: true,
      resolution: window.devicePixelRatio || 1,
      preference: "webgl"
    })
    container.appendChild(this.app.canvas)

    this.viewport = new Viewport({
      events: this.app.renderer.events,
      screenWidth: container.clientWidth,
      screenHeight: container.clientHeight,
      worldWidth: 10_000,
      worldHeight: 10_000
    })
    this.viewport
      .drag({ wheel: false })
      .pinch()
      .wheel({ smooth: 4, percent: 0.12, trackpadPinch: true, wheelZoom: true })
      .decelerate({ friction: 0.94 })
      .clampZoom({ minScale: 0.15, maxScale: 4 })
    this.viewport.moveCenter(0, 0)

    this.app.stage.addChild(this.viewport)
    this.viewport.addChild(this.linksLayer)
    this.viewport.addChild(this.nodesLayer)

    this.app.stage.eventMode = "static"
    this.app.stage.hitArea = this.app.screen
  }

  setDragCallbacks(callbacks: DragCallbacks) {
    this.dragCallbacks = callbacks
  }

  zoomBy(factor: number) {
    if (!this.viewport) return
    const center = this.viewport.center
    this.viewport.animate({
      scale: this.viewport.scale.x * factor,
      position: center,
      time: 180,
      ease: "easeInOutSine"
    })
  }

  zoomReset() {
    if (!this.viewport) return
    this.viewport.animate({
      scale: 1,
      position: { x: 0, y: 0 },
      time: 240,
      ease: "easeInOutSine"
    })
  }

  setIds(ids: string[]) {
    this.ids = ids
    for (const existingId of Array.from(this.sprites.keys())) {
      if (!ids.includes(existingId)) {
        const entry = this.sprites.get(existingId)
        if (entry) {
          entry.container.destroy({ children: true })
          this.sprites.delete(existingId)
        }
        this.positions.delete(existingId)
      }
    }
  }

  setGraphData(nodes: RenderNode[], edges: RenderEdge[]) {
    this.nodeData.clear()
    for (const n of nodes) this.nodeData.set(n.id, n)
    this.edgeData = edges
    this.redrawAll()
  }

  applyTick(positions: Float32Array) {
    if (positions.length !== this.ids.length * 2) return
    for (let i = 0; i < this.ids.length; i += 1) {
      const id = this.ids[i]
      const x = positions[i * 2]
      const y = positions[i * 2 + 1]
      this.positions.set(id, { x, y })
      const entry = this.sprites.get(id)
      if (entry) {
        entry.container.position.set(x, y)
      }
    }
    this.redrawLinks()
  }

  getPositions(): Map<string, { x: number; y: number }> {
    return new Map(this.positions)
  }

  destroy() {
    this.app.destroy(true, { children: true, texture: true })
  }

  private redrawAll() {
    const lodActive = shouldHideLabels(this.nodeData.size)

    for (const id of Array.from(this.sprites.keys())) {
      if (!this.nodeData.has(id)) {
        this.sprites.get(id)?.container.destroy({ children: true })
        this.sprites.delete(id)
      }
    }

    for (const node of this.nodeData.values()) {
      const existing = this.sprites.get(node.id)
      if (existing) {
        existing.node = node
        this.updateSprite(existing, node, lodActive)
      } else {
        const created = this.createSprite(node, lodActive)
        this.sprites.set(node.id, created)
        this.nodesLayer.addChild(created.container)
        const pos = this.positions.get(node.id)
        if (pos) created.container.position.set(pos.x, pos.y)
      }
    }

    this.redrawLinks()
  }

  private createSprite(node: RenderNode, lodActive: boolean): SpriteEntry {
    const container = new Container()
    const disc = new Graphics()
    const entry: SpriteEntry = { container, disc, label: null, node }

    container.addChild(disc)
    this.paintDisc(disc, node, lodActive, false, false)

    container.eventMode = "static"
    container.cursor = "grab"
    container.hitArea = { contains: (x, y) => {
      const r = radiusFor(node.isOpen, lodActive) + 4
      return x * x + y * y <= r * r
    }}

    container.on("pointerover", () => {
      if (this.dragId) return
      this.hoverId = node.id
      this.paintDisc(disc, entry.node, shouldHideLabels(this.nodeData.size), true, false)
      this.redrawLinks()
    })
    container.on("pointerout", () => {
      if (this.hoverId === node.id) {
        this.hoverId = null
        this.paintDisc(disc, entry.node, shouldHideLabels(this.nodeData.size), false, this.dragId === node.id)
        this.redrawLinks()
      }
    })
    container.on("pointerdown", (e: FederatedPointerEvent) => {
      if (!this.dragCallbacks) return
      e.stopPropagation()
      this.dragId = node.id
      this.viewport.pause = true
      container.cursor = "grabbing"
      const world = this.viewport.toWorld(e.global.x, e.global.y)
      this.dragCallbacks.onDragStart(node.id, world.x, world.y)
      this.paintDisc(disc, entry.node, shouldHideLabels(this.nodeData.size), false, true)

      const onMove = (ev: FederatedPointerEvent) => {
        if (this.dragId !== node.id) return
        const w = this.viewport.toWorld(ev.global.x, ev.global.y)
        this.dragCallbacks?.onDragMove(node.id, w.x, w.y)
      }
      const onUp = () => {
        if (this.dragId !== node.id) return
        this.dragCallbacks?.onDragEnd(node.id)
        this.dragId = null
        this.viewport.pause = false
        container.cursor = "grab"
        this.paintDisc(disc, entry.node, shouldHideLabels(this.nodeData.size), this.hoverId === node.id, false)
        this.app.stage.off("pointermove", onMove)
        this.app.stage.off("pointerup", onUp)
        this.app.stage.off("pointerupoutside", onUp)
      }

      this.app.stage.on("pointermove", onMove)
      this.app.stage.on("pointerup", onUp)
      this.app.stage.on("pointerupoutside", onUp)
    })

    if (!lodActive) {
      const label = new Text({
        text: trimTitle(node.title, node.domain),
        style: LABEL_STYLE
      })
      label.anchor.set(0.5, 0)
      label.position.set(0, radiusFor(node.isOpen, lodActive) + 3)
      label.eventMode = "none"
      container.addChild(label)
      entry.label = label
    }

    return entry
  }

  private updateSprite(entry: SpriteEntry, node: RenderNode, lodActive: boolean) {
    const hovered = this.hoverId === node.id
    const dragging = this.dragId === node.id
    this.paintDisc(entry.disc, node, lodActive, hovered, dragging)
    const displayLabel = !lodActive

    if (displayLabel && !entry.label) {
      const label = new Text({
        text: trimTitle(node.title, node.domain),
        style: LABEL_STYLE
      })
      label.anchor.set(0.5, 0)
      label.position.set(0, radiusFor(node.isOpen, lodActive) + 3)
      label.eventMode = "none"
      entry.container.addChild(label)
      entry.label = label
    } else if (!displayLabel && entry.label) {
      entry.container.removeChild(entry.label)
      entry.label.destroy()
      entry.label = null
    } else if (entry.label) {
      entry.label.text = trimTitle(node.title, node.domain)
      entry.label.position.set(0, radiusFor(node.isOpen, lodActive) + 3)
    }
  }

  private paintDisc(disc: Graphics, node: RenderNode, lodActive: boolean, hovered: boolean, dragging: boolean) {
    const r = radiusFor(node.isOpen, lodActive)
    const highlight = hovered || dragging
    const color = highlight ? ACCENT : node.isOpen ? NODE_OPEN : NODE_CLOSED
    const alpha = node.isOpen || highlight ? 1 : 0.5
    disc.clear()
    disc.circle(0, 0, r)
    disc.fill({ color, alpha })
    if (highlight) {
      disc.circle(0, 0, r + 3)
      disc.stroke({ color: ACCENT, alpha: 0.35, width: 2 })
    } else if (node.isOpen) {
      disc.circle(0, 0, r + 2)
      disc.stroke({ color: NODE_OPEN, alpha: 0.18, width: 1 })
    }
  }

  private redrawLinks() {
    this.linksLayer.clear()
    const lodActive = shouldHideLabels(this.nodeData.size)
    const groups = new Map<string, { style: EdgeStyle; segments: RenderEdge[] }>()
    const accentEdges: RenderEdge[] = []

    for (const edge of this.edgeData) {
      if (!this.positions.has(edge.parentId) || !this.positions.has(edge.childId)) continue
      if (this.hoverId && (edge.parentId === this.hoverId || edge.childId === this.hoverId)) {
        accentEdges.push(edge)
        continue
      }
      if (this.dragId && (edge.parentId === this.dragId || edge.childId === this.dragId)) {
        accentEdges.push(edge)
        continue
      }
      const style = EDGE_STYLES[edge.kind] ?? EDGE_STYLES.other
      const key = `${style.color}|${style.alpha}|${style.width}|${style.dash?.join(",") ?? "s"}`
      let group = groups.get(key)
      if (!group) {
        group = { style, segments: [] }
        groups.set(key, group)
      }
      group.segments.push(edge)
    }

    const trimForEdge = (edge: RenderEdge) => {
      const a = this.positions.get(edge.parentId)!
      const b = this.positions.get(edge.childId)!
      const rParent = radiusFor(this.nodeData.get(edge.parentId)?.isOpen ?? true, lodActive) + 2
      const rChild = radiusFor(this.nodeData.get(edge.childId)?.isOpen ?? true, lodActive) + 2
      return trimLine(a.x, a.y, b.x, b.y, rParent, rChild)
    }

    for (const { style, segments } of groups.values()) {
      for (const edge of segments) {
        const t = trimForEdge(edge)
        if (!t) continue
        this.drawSegment(t.x1, t.y1, t.x2, t.y2, style.dash)
      }
      this.linksLayer.stroke({ color: style.color, alpha: style.alpha, width: style.width })

      for (const edge of segments) {
        const t = trimForEdge(edge)
        if (!t) continue
        this.drawArrowhead(t.x2, t.y2, t.ux, t.uy)
        this.linksLayer.fill({ color: style.color, alpha: style.alpha })
      }
    }

    if (accentEdges.length > 0) {
      for (const edge of accentEdges) {
        const t = trimForEdge(edge)
        if (!t) continue
        const dash = (EDGE_STYLES[edge.kind] ?? EDGE_STYLES.other).dash
        this.drawSegment(t.x1, t.y1, t.x2, t.y2, dash)
      }
      this.linksLayer.stroke({ color: ACCENT, alpha: 0.9, width: 1.6 })

      for (const edge of accentEdges) {
        const t = trimForEdge(edge)
        if (!t) continue
        this.drawArrowhead(t.x2, t.y2, t.ux, t.uy)
        this.linksLayer.fill({ color: ACCENT, alpha: 0.95 })
      }
    }
  }

  private drawArrowhead(tipX: number, tipY: number, ux: number, uy: number) {
    const baseX = tipX - ux * ARROW_LEN
    const baseY = tipY - uy * ARROW_LEN
    const px = -uy
    const py = ux
    this.linksLayer.moveTo(tipX, tipY)
    this.linksLayer.lineTo(baseX + px * ARROW_WIDTH, baseY + py * ARROW_WIDTH)
    this.linksLayer.lineTo(baseX - px * ARROW_WIDTH, baseY - py * ARROW_WIDTH)
    this.linksLayer.closePath()
  }

  private drawSegment(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    dash: [number, number] | null
  ) {
    if (!dash) {
      this.linksLayer.moveTo(x1, y1)
      this.linksLayer.lineTo(x2, y2)
      return
    }
    const dx = x2 - x1
    const dy = y2 - y1
    const len = Math.hypot(dx, dy)
    if (len === 0) return
    const ux = dx / len
    const uy = dy / len
    const [on, off] = dash
    let traveled = 0
    while (traveled < len) {
      const segOn = Math.min(on, len - traveled)
      const sx = x1 + ux * traveled
      const sy = y1 + uy * traveled
      const ex = x1 + ux * (traveled + segOn)
      const ey = y1 + uy * (traveled + segOn)
      this.linksLayer.moveTo(sx, sy)
      this.linksLayer.lineTo(ex, ey)
      traveled += on + off
    }
  }
}

function trimTitle(title: string, domain: string): string {
  const base = (title || domain || "").trim()
  if (base.length <= 28) return base
  return `${base.slice(0, 27)}…`
}

function trimLine(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  rA: number,
  rB: number
): { x1: number; y1: number; x2: number; y2: number; ux: number; uy: number } | null {
  const dx = bx - ax
  const dy = by - ay
  const len = Math.hypot(dx, dy)
  if (len <= rA + rB + ARROW_LEN) return null
  const ux = dx / len
  const uy = dy / len
  return {
    x1: ax + ux * rA,
    y1: ay + uy * rA,
    x2: bx - ux * rB,
    y2: by - uy * rB,
    ux,
    uy
  }
}
