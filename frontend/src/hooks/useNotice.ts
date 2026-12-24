// The green line a page shows after a form page saved, ex: "Changes saved."
// It comes in the navigation state and is cleared from history, so a refresh doesn't show it again.

import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

function noticeOf(state: unknown): string | null {
  const notice = (state as { notice?: unknown } | null)?.notice
  return typeof notice === 'string' ? notice : null
}

export function useNotice() {
  const location = useLocation()
  const navigate = useNavigate()
  const [notice, setNotice] = useState(() => noticeOf(location.state))

  useEffect(() => {
    if (noticeOf(location.state)) {
      navigate(location.pathname + location.search, { replace: true, state: null })
    }
  }, [location, navigate])

  return [notice, setNotice] as const
}
