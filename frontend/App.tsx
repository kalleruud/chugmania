import { TooltipProvider } from '@/components/ui/tooltip'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { BrowserRouter } from 'react-router'
import AppRoutes from './app/AppRoutes'

import { AuthProvider } from './contexts/AuthContext'
import { ConnectionProvider } from './contexts/ConnectionContext'
import { DataProvider } from './contexts/DataContext'
import TimeEntryInputProvider from './contexts/TimeEntryInputContext'
import './index.css'
import { reloadOnStaleBuild } from './lib/stale-build'

reloadOnStaleBuild()

const root = document.getElementById('root')
if (!root) throw new Error("HTML element has no 'root'-tag.")

createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <ConnectionProvider>
          <DataProvider>
            <AuthProvider>
              <TimeEntryInputProvider>
                <TooltipProvider delayDuration={200}>
                  <AppRoutes />
                </TooltipProvider>
              </TimeEntryInputProvider>
            </AuthProvider>
          </DataProvider>
        </ConnectionProvider>
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>
)
