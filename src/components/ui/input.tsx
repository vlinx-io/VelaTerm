//! shadcn/ui Input primitive styled with VelaTerm Option 1a New York tokens.

import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        data-slot="input"
        className={cn(
          "flex h-[var(--sh-ctrl-h,30px)] w-full min-w-0 rounded-md border border-input bg-card px-2.5 py-1 text-[length:var(--ui-fs,12.5px)] text-foreground shadow-xs transition-[color,border-color,box-shadow] outline-none placeholder:text-muted-foreground/75 focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/25",
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
