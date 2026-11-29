//! shadcn/ui Button primitive tailored for VelaTerm's desktop density and Option 1a tokens.

import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-[length:var(--ui-fs,12.5px)] font-medium transition-[color,background-color,border-color,box-shadow] outline-none select-none cursor-pointer disabled:pointer-events-none disabled:opacity-50 focus-visible:ring-[3px] focus-visible:ring-ring/45 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90 focus-visible:ring-destructive/30",
        "destructive-outline":
          "border border-destructive/40 bg-card text-destructive shadow-xs hover:bg-destructive/10",
        outline:
          "border border-input bg-card text-foreground shadow-xs hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-[var(--sh-ctrl-h,30px)] px-3 py-1",
        sm: "h-[var(--sh-ctrl-h-sm,26px)] px-2.5 text-[calc(var(--ui-fs,12.5px)-0.5px)]",
        xs: "h-[22px] rounded-sm px-2 text-[11px] gap-1",
        lg: "h-9 px-4 text-[13px]",
        icon: "h-[var(--sh-ctrl-h,30px)] w-[var(--sh-ctrl-h,30px)] p-0",
        "icon-sm": "h-[var(--sh-ctrl-h-sm,26px)] w-[var(--sh-ctrl-h-sm,26px)] p-0",
        "icon-xs": "h-[22px] w-[22px] rounded-sm p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type, ...props }, ref) => {
    const Comp = asChild ? Slot.Root : "button";
    return (
      <Comp
        ref={ref}
        data-slot="button"
        data-variant={variant ?? "default"}
        type={asChild ? undefined : (type ?? "button")}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
