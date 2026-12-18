import * as React from "react"

import { cn } from "@/lib/utils"

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        // Champ rempli, sans contour (guide des écrans métier, § 4)
        "flex min-h-[84px] w-full rounded-xl border-0 bg-tint px-3.5 py-3 text-base transition-[background-color,box-shadow] outline-none placeholder:text-muted-foreground hover:bg-tint-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        "focus-visible:bg-card focus-visible:shadow-(--focus)",
        "aria-invalid:bg-destructive-soft/50 aria-invalid:shadow-[inset_0_0_0_1.5px_var(--destructive)] aria-invalid:focus-visible:shadow-[inset_0_0_0_1.5px_var(--destructive),var(--focus)]",
        className,
      )}
      ref={ref}
      {...props}
    />
  )
})

Textarea.displayName = "Textarea"

export { Textarea }
