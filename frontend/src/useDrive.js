import { apiBase, cloud, headers, expire } from './cloud'
import { useCallback, useEffect, useRef, useState } from 'react'

// Reject stale responses if two requests overlap or the active profile changes.
export function useDrive(profile) {
  const [data, setData] = useState(null)
  const [boardStatus, setBoardStatus] = useState(null)
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const revision = useRef(0)
  const writing = useRef(false)

  const refresh = useCallback(async () => {
    if (writing.current) return
    const current = ++revision.current
    try {
      const response = await fetch(apiBase + '/api/board', {
        headers: headers(profile),
        signal: AbortSignal.timeout(7000),
      })
      if (cloud && response.status === 401) {
        expire(401)
        return
      }
      if (current !== revision.current) return
      if (!response.ok) {
        setBoardStatus(response.status)
        setOffline(true)
        return
      }
      const board = await response.json()
      if (!Array.isArray(board?.people) || !Array.isArray(board?.donations) ||
        !Array.isArray(board?.shelters) || (cloud && !board.people.some(p => p.id === board.me)))
        throw Error('Invalid board response')
      if (current === revision.current) {
        setData(board)
        setBoardStatus(response.status)
        setOffline(false)
      }
    } catch {
      if (current === revision.current) {
        setBoardStatus(null)
        setOffline(true)
      }
    }
  }, [profile])

  useEffect(() => {
    refresh()
    const timer = setInterval(
      () => {
        if (!document.hidden) refresh()
      },
      cloud ? 20000 : 8000,
    )
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      revision.current++
    }
  }, [refresh])

  // Refresh right when the next hold is due, including in a quiet browser tab.
  useEffect(() => {
    if (!data) return
    const times = data.donations.filter((d) => d.expires).map((d) => d.expires)
    if (!times.length) return
    const timer = setTimeout(refresh, Math.max(200, Math.min(...times) - data.serverTime + 80))
    return () => clearTimeout(timer)
  }, [data, refresh])

  async function act(action, id, body = {}) {
    if (writing.current) return
    writing.current = true
    revision.current++
    setBusy(true)
    setError('')
    const path = action === 'post' ? '' : '/' + id + '/' + action
    try {
      const response = await fetch(apiBase + '/api/donations' + path, {
        method: 'POST',
        headers: { ...headers(profile), 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      })
      if (cloud && response.status === 401) {
        expire(401)
        return
      }
      const board = await response.json()
      if (!response.ok) {
        setError(board.error || 'The request failed. Please refresh and try again.')
        return
      }
      setData(board)
      setOffline(false)
      return board
    } catch {
      setError('Could not confirm the change. Check the board before trying again.')
    } finally {
      writing.current = false
      setBusy(false)
      refresh()
    }
  }
  return { data, boardStatus, offline, error, clearError: () => setError(''), busy, act, refresh }
}
