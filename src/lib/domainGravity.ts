import type { DomainGravityMap } from "./types"

const GOLDEN_ANGLE = 2.399963229728653
const RADIUS_BASE = 140

export function placeDomain(index: number): { x: number; y: number } {
  const theta = index * GOLDEN_ANGLE
  const r = RADIUS_BASE * Math.sqrt(index + 1)
  return { x: r * Math.cos(theta), y: r * Math.sin(theta) }
}

export function buildGravityMap(domains: Iterable<string>): DomainGravityMap {
  const sorted = Array.from(new Set(domains)).sort((a, b) => a.localeCompare(b))
  const map: DomainGravityMap = {}
  sorted.forEach((domain, i) => {
    map[domain] = placeDomain(i)
  })
  return map
}

export function extendGravityMap(
  existing: DomainGravityMap,
  domains: Iterable<string>
): DomainGravityMap {
  const next = { ...existing }
  const nextIndex = Object.keys(next).length
  let i = nextIndex
  for (const d of domains) {
    if (!next[d]) {
      next[d] = placeDomain(i)
      i += 1
    }
  }
  return next
}
