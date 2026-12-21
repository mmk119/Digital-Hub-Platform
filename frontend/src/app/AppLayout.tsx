import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation, useMatches } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { SidePanel } from '../components'
import { SearchBox } from './SearchBox'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

interface RouteHandle {
  title?: string
}

// The shell around every signed in page: sidebar, top bar, and the page itself.
export function AppLayout() {
  const { user } = useAuth()
  const location = useLocation()
  const matches = useMatches()
  const [menuOpen, setMenuOpen] = useState(false)

  const handle = matches[matches.length - 1]?.handle as RouteHandle | undefined
  const title = handle?.title ?? 'Digital-Hub Platform'

  useEffect(() => {
    document.title = `${title} | Digital-Hub Platform`
  }, [title])

  if (!user) {
    return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />
  }

  return (
    <div className="flex min-h-screen bg-page">
      <a
        href="#main"
        className="sr-only z-50 rounded-control bg-paper px-4 py-3 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to the page
      </a>

      <aside
        aria-label="Sidebar"
        className="sticky top-0 hidden h-screen w-64 flex-none overflow-y-auto border-r border-line bg-paper md:block"
      >
        <Sidebar />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar title={title} onOpenMenu={() => setMenuOpen(true)} />
        <main
          id="main"
          tabIndex={-1}
          className="flex w-full max-w-[1280px] flex-col gap-6 p-4 md:p-8"
        >
          <Outlet />
        </main>
      </div>

      <SidePanel open={menuOpen} title="Menu" side="left" onClose={() => setMenuOpen(false)}>
        <div className="-mx-6 -my-5 flex h-full flex-col">
          {/* On phones the search lives in the menu, which closes when you pick a result */}
          <SearchBox className="relative mx-4 mt-5" onNavigate={() => setMenuOpen(false)} />
          {/* The phone menu closes when you pick a page */}
          <div className="min-h-0 flex-1">
            <Sidebar onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      </SidePanel>
    </div>
  )
}
