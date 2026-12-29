export function reindexPositions<T extends { id: string }>(items: readonly T[]): T[] {
  return items.map((item, idx) => {
    const record = item as Record<string, unknown>
    if (typeof record.position === 'number') {
      return { ...item, position: idx } as T
    }
    return item
  })
}
