import type React from "react"

import { titrePage } from "@/lib/titre-page"

export const metadata = titrePage("Consultations — Santé")

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
