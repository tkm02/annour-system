import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:shadow-(--focus) aria-invalid:ring-destructive/70 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[0_1px_2px_rgb(0_69_118/0.25)] hover:bg-primary-hover dark:shadow-none",
        destructive:
          "bg-destructive text-white shadow-xs hover:bg-destructive/90 focus-visible:ring-destructive/70 dark:bg-destructive/60",
        // Plus de bouton bordé (guide § 8.1). « outline » est conservé pour ne pas toucher les 130 écrans : bouton
        // blanc posé sur le fond, tonal dans une carte ou un dialogue ; tonal partout en sombre (surface = carte).
        outline: [
          "bg-card text-primary shadow-soft hover:bg-accent hover:text-accent-foreground",
          "in-data-[slot=card]:bg-accent in-data-[slot=card]:text-accent-foreground in-data-[slot=card]:shadow-none in-data-[slot=card]:hover:bg-accent-hover",
          "in-data-[slot=dialog-content]:bg-accent in-data-[slot=dialog-content]:text-accent-foreground in-data-[slot=dialog-content]:shadow-none",
          "in-data-[slot=alert-dialog-content]:bg-accent in-data-[slot=alert-dialog-content]:text-accent-foreground in-data-[slot=alert-dialog-content]:shadow-none",
          "dark:bg-accent dark:text-accent-foreground dark:hover:bg-accent-hover",
        ].join(" "),
        tonal: "bg-accent text-accent-foreground hover:bg-accent-hover",
        white: "bg-card text-primary shadow-soft hover:bg-accent hover:text-accent-foreground dark:bg-accent dark:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80",
        ghost:
          "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 rounded-lg gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-xl px-6 has-[>svg]:px-4",
        icon: "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant ?? "default"}
      data-size={size ?? "default"}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
