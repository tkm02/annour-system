import type React from "react"

import { titrePage } from "@/lib/titre-page"

export const metadata = titrePage("Membres CO 2025")

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
