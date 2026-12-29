import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export interface UseCmsHistoryOptions {
  maxSteps?: number
  coalesceMs?: number
  enableShortcuts?: boolean
}

export interface UseCmsHistoryResult<T> {
  value: T
  serverSnapshot: T
  isDirty: boolean
  canUndo: boolean
  canRedo: boolean
  undoCount: number
  redoCount: number
  setField: (next: T | ((prev: T) => T), coalesceKey?: string) => void
  commit: (next: T | ((prev: T) => T)) => void
  undo: () => void
  redo: () => void
  resetBaseline: (nextSnapshot: T) => void
  markSaved: (savedSnapshot?: T) => void
}

interface HistoryState<T> {
  value: T
  serverSnapshot: T
  past: T[]
  future: T[]
}

const DEFAULT_MAX_STEPS = 50
const DEFAULT_COALESCE_MS = 400

function resolveNext<T>(next: T | ((prev: T) => T), prev: T): T {
  return typeof next === 'function' ? (next as (prev: T) => T)(prev) : next
}

function areEqualJson(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return false
  }
}

export function useCmsHistory<T>(
  initialValue: T,
  options: UseCmsHistoryOptions = {},
): UseCmsHistoryResult<T> {
  const maxSteps = Math.max(1, options.maxSteps ?? DEFAULT_MAX_STEPS)
  const coalesceMs = Math.max(0, options.coalesceMs ?? DEFAULT_COALESCE_MS)
  const enableShortcuts = options.enableShortcuts ?? true

  const initialHistoryState: HistoryState<T> = {
    value: initialValue,
    serverSnapshot: initialValue,
    past: [],
    future: [],
  }

  const [state, setState] = useState<HistoryState<T>>(initialHistoryState)
  const stateRef = useRef<HistoryState<T>>(initialHistoryState)

  const coalesceRef = useRef<{ key: string; timestamp: number } | null>(null)

  const applyState = useCallback((updater: (prev: HistoryState<T>) => HistoryState<T>) => {
    const nextState = updater(stateRef.current)
    stateRef.current = nextState
    setState(nextState)
  }, [])

  const setField = useCallback(
    (next: T | ((prev: T) => T), coalesceKey?: string) => {
      const now = Date.now()
      applyState((prev) => {
        const nextValue = resolveNext(next, prev.value)
        if (Object.is(nextValue, prev.value)) {
          return prev
        }

        const activeWindow = coalesceRef.current
        const canCoalesce =
          coalesceKey !== undefined &&
          coalesceKey.length > 0 &&
          activeWindow !== null &&
          activeWindow.key === coalesceKey &&
          now - activeWindow.timestamp < coalesceMs

        if (canCoalesce) {
          coalesceRef.current = { key: coalesceKey, timestamp: now }
          return {
            ...prev,
            value: nextValue,
            future: [],
          }
        }

        if (coalesceKey !== undefined && coalesceKey.length > 0) {
          coalesceRef.current = { key: coalesceKey, timestamp: now }
        } else {
          coalesceRef.current = null
        }

        const nextPast = [...prev.past, prev.value]
        if (nextPast.length > maxSteps) {
          nextPast.splice(0, nextPast.length - maxSteps)
        }

        return {
          ...prev,
          value: nextValue,
          past: nextPast,
          future: [],
        }
      })
    },
    [applyState, coalesceMs, maxSteps],
  )

  const commit = useCallback(
    (next: T | ((prev: T) => T)) => {
      coalesceRef.current = null
      applyState((prev) => {
        const nextValue = resolveNext(next, prev.value)
        if (areEqualJson(nextValue, prev.value)) {
          return prev
        }

        const nextPast = [...prev.past, prev.value]
        if (nextPast.length > maxSteps) {
          nextPast.splice(0, nextPast.length - maxSteps)
        }

        return {
          ...prev,
          value: nextValue,
          past: nextPast,
          future: [],
        }
      })
    },
    [applyState, maxSteps],
  )

  const undo = useCallback(() => {
    coalesceRef.current = null
    applyState((prev) => {
      if (prev.past.length === 0) return prev
      const previous = prev.past[prev.past.length - 1]
      const nextPast = prev.past.slice(0, -1)
      const nextFuture = [prev.value, ...prev.future].slice(0, maxSteps)
      return {
        ...prev,
        value: previous,
        past: nextPast,
        future: nextFuture,
      }
    })
  }, [applyState, maxSteps])

  const redo = useCallback(() => {
    coalesceRef.current = null
    applyState((prev) => {
      if (prev.future.length === 0) return prev
      const [nextValue, ...restFuture] = prev.future
      const nextPast = [...prev.past, prev.value]
      if (nextPast.length > maxSteps) {
        nextPast.splice(0, nextPast.length - maxSteps)
      }
      return {
        ...prev,
        value: nextValue,
        past: nextPast,
        future: restFuture,
      }
    })
  }, [applyState, maxSteps])

  const resetBaseline = useCallback(
    (nextSnapshot: T) => {
      coalesceRef.current = null
      applyState(() => ({
        value: nextSnapshot,
        serverSnapshot: nextSnapshot,
        past: [],
        future: [],
      }))
    },
    [applyState],
  )

  const markSaved = useCallback(
    (savedSnapshot?: T) => {
      coalesceRef.current = null
      applyState((prev) => {
        if (savedSnapshot !== undefined) {
          return {
            ...prev,
            value: savedSnapshot,
            serverSnapshot: savedSnapshot,
          }
        }
        return {
          ...prev,
          serverSnapshot: prev.value,
        }
      })
    },
    [applyState],
  )

  useEffect(() => {
    if (!enableShortcuts || typeof window === 'undefined') return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return

      const key = event.key.toLowerCase()
      if (key === 'z' && !event.shiftKey) {
        if (stateRef.current.past.length === 0) return
        event.preventDefault()
        undo()
        return
      }

      if ((key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey)) {
        if (stateRef.current.future.length === 0) return
        event.preventDefault()
        redo()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [enableShortcuts, redo, undo])

  const isDirty = useMemo(
    () => !areEqualJson(state.value, state.serverSnapshot),
    [state.value, state.serverSnapshot],
  )

  return {
    value: state.value,
    serverSnapshot: state.serverSnapshot,
    isDirty,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    undoCount: state.past.length,
    redoCount: state.future.length,
    setField,
    commit,
    undo,
    redo,
    resetBaseline,
    markSaved,
  }
}
