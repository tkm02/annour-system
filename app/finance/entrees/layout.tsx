import type React from "react"

import { titrePage } from "@/lib/titre-page"

export const metadata = titrePage("Entrées — Finances")

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
