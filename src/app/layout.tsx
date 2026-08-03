import type { Metadata } from 'next'
import './css/globals.css'

export const metadata: Metadata = {
  title: { default: 'BusinessOS', template: '%s · BusinessOS' },
  description: 'Your AI-powered business command center',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  )
}
