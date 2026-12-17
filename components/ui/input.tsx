import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      // Certaines extensions de navigateur (ex. Temp Mail) injectent des attributs dans les champs
      // avant l'hydratation React : on ignore ces écarts d'attributs sur ce seul élément.
      suppressHydrationWarning
      // Champ rempli, sans contour (guide des écrans métier, § 4) : fond teinté, anneau au focus et en erreur
      className={cn(
        "file:text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground flex h-10 w-full min-w-0 rounded-xl border-0 bg-tint px-3.5 py-1 text-base transition-[background-color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium hover:bg-tint-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        "focus-visible:bg-card focus-visible:shadow-(--focus)",
        "aria-invalid:bg-destructive-soft/50 aria-invalid:shadow-[inset_0_0_0_1.5px_var(--destructive)] aria-invalid:focus-visible:shadow-[inset_0_0_0_1.5px_var(--destructive),var(--focus)]",
        className
      )}
      {...props}
    />
  )
}

export { Input }
