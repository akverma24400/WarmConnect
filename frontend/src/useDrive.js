import { useCallback, useEffect, useRef, useState } from 'react'

// Reject stale responses if two requests overlap or the active profile changes.
export function useDrive(profile) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const revision = useRef(0)
  const writing = useRef(false)

  const refresh = useCallback(async () => {
    if (writing.current) return
    const current = ++revision.current
    try {
      const response = await fetch('/api/board', {
        headers: { 'X-Profile': profile },
        signal: AbortSignal.timeout(7000),
      })
      const board = await response.json()
      if (!response.ok) throw new Error(board.error)
      if (current === revision.current) {
        setData(board)
        setOffline(false)
      }
    } catch {
      if (current === revision.current) setOffline(true)
    }
  }, [profile])

  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, 8000)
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
      const response = await fetch('/api/donations' + path, {
        method: 'POST',
        headers: { 'X-Profile': profile, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      })
      const board = await response.json()
      if (!response.ok) {
        setError(board.error)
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
  return { data, offline, error, clearError: () => setError(''), busy, act, refresh }
}
