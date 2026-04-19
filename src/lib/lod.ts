export const LOD_NODE_THRESHOLD = 2000

export function shouldHideLabels(nodeCount: number): boolean {
  return nodeCount > LOD_NODE_THRESHOLD
}

export function radiusFor(isOpen: boolean, lodActive: boolean): number {
  const base = isOpen ? 6 : 4
  return lodActive ? base * 0.6 : base
}
