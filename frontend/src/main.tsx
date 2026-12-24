import '@fontsource-variable/plus-jakarta-sans'
import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { appRoutes } from './app/router'
import { AuthProvider } from './auth/AuthProvider'

async function start() {
  // "npm run dev:mocks" answers API calls with fake data from src/mocks
  if (import.meta.env.DEV && import.meta.env.MODE === 'mocks') {
    const { worker } = await import('./mocks/browser')
    await worker.start({ onUnhandledFrame: 'bypass' })
  }

  const router = createBrowserRouter(appRoutes)

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </StrictMode>,
  )
}

void start()
