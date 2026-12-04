//! shadcn/ui Toggle primitive backed by Radix Toggle.

import * as React from "react";
import { Toggle as TogglePrimitive } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const toggleVariants = cva(
  "inline-flex items-center justify-center gap-1.5 rounded-sm text-ui-sm font-medium transition-[background-color,color,box-shadow] outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/45 disabled:pointer-events-none disabled:opacity-50 data-[state=on]:bg-[var(--accent-soft)] data-[state=on]:text-primary data-[state=on]:shadow-xs",
  {
    variants: {
      variant: {
        default: "bg-transparent text-muted-foreground",
        outline:
          "border border-input bg-transparent text-muted-foreground shadow-xs hover:bg-accent data-[state=on]:border-primary/40 data-[state=on]:bg-[var(--accent-soft)] data-[state=on]:text-foreground",
      },
      size: {
        default: "min-h-[var(--sh-ctrl-h-sm,30px)] px-3 py-1",
        sm: "min-h-[26px] px-2.5 py-0.5 text-ui-xs",
        lg: "min-h-[var(--sh-ctrl-h,34px)] px-3.5 py-1.5 text-ui",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

const Toggle = React.forwardRef<
  React.ComponentRef<typeof TogglePrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof TogglePrimitive.Root> & VariantProps<typeof toggleVariants>
>(({ className, variant, size, ...props }, ref) => (
  <TogglePrimitive.Root
    ref={ref}
    data-slot="toggle"
    className={cn(toggleVariants({ variant, size, className }))}
    {...props}
  />
));
Toggle.displayName = "Toggle";

export { Toggle, toggleVariants };
