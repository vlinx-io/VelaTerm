//! shadcn/ui Badge primitive with semantic status variants.

import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-sm border px-1.5 py-0.5 text-[11px] font-medium leading-none transition-colors [&>svg]:size-3 [&>svg]:pointer-events-none",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        outline: "border-border bg-transparent text-foreground",
        destructive:
          "border-destructive/30 bg-destructive/12 text-destructive",
        accent:
          "border-[var(--accent-line)] bg-[var(--accent-soft)] text-[var(--accent)]",
        success:
          "border-[color-mix(in_oklch,var(--green)_35%,transparent)] bg-[color-mix(in_oklch,var(--green)_12%,transparent)] text-[var(--green)]",
        warning:
          "border-[color-mix(in_oklch,var(--yellow)_38%,transparent)] bg-[color-mix(in_oklch,var(--yellow)_14%,transparent)] text-[var(--yellow)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  asChild?: boolean;
}

function Badge({ className, variant, asChild = false, ...props }: BadgeProps) {
  const Comp = asChild ? Slot.Root : "span";
  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
