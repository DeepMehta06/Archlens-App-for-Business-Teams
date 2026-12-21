'use client'

import { useEffect, useState } from 'react'
import AuthLayoutWrapper from '@/components/AuthLayoutWrapper'
import { Analytics } from '@vercel/analytics/react'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { Toaster } from 'react-hot-toast'

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  return (
    <>
      <div className={mounted ? 'cz-shortcut-listen' : ''}>
        <ThemeProvider>
          <AuthLayoutWrapper>{children}</AuthLayoutWrapper>
        </ThemeProvider>
      </div>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#151519',
            color: '#FFFFFF',
            border: '1px solid rgba(156, 163, 175, 0.3)',
          },
          success: {
            iconTheme: {
              primary: '#10B981',
              secondary: '#FFFFFF',
            },
          },
          error: {
            iconTheme: {
              primary: '#F43F5E',
              secondary: '#FFFFFF',
            },
          },
        }}
      />
      <Analytics />
    </>
  )
} 