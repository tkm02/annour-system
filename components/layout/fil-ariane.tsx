"use client"

import { Fragment } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { useAuth } from "@/contexts/auth-context"
import { breadcrumbFor, SUB_PAGE_LABELS } from "@/lib/nav-ui"
import { navigationFor } from "@/lib/navigation"

/**
 * Fil d'Ariane posé sur le fond, au-dessus du titre de page (guide § 6). Sur le fond, les étapes sont en
 * --muted-foreground (le gris --subtle-foreground n'y atteint pas 4,5:1) ; la page active est en couleur d'accent.
 */
export default function FilAriane() {
  const { user } = useAuth()
  const pathname = usePathname() ?? ""
  const crumbs = breadcrumbFor(navigationFor(user?.role), pathname, SUB_PAGE_LABELS)
  if (crumbs.length === 0) return null

  return (
    // Sur téléphone, le titre suffit : le fil d'Ariane n'y répéterait que la page active
    <Breadcrumb className="hidden pt-0.5 pb-1.5 sm:block">
      <BreadcrumbList className="flex-nowrap text-[13.5px] text-muted-foreground">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1
          return (
            <Fragment key={`${crumb.label}-${index}`}>
              {index > 0 && <BreadcrumbSeparator className="hidden sm:block" />}
              <BreadcrumbItem className={last ? "min-w-0" : "hidden sm:inline-flex"}>
                {last ? (
                  <BreadcrumbPage className="truncate font-semibold text-primary">{crumb.label}</BreadcrumbPage>
                ) : crumb.href ? (
                  <BreadcrumbLink asChild className="text-muted-foreground hover:text-foreground">
                    <Link href={crumb.href}>{crumb.label}</Link>
                  </BreadcrumbLink>
                ) : (
                  <span>{crumb.label}</span>
                )}
              </BreadcrumbItem>
            </Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
