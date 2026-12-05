//! shadcn/ui Kbd keycap primitive.

import * as React from "react";
import { cn } from "@/lib/utils";

function Kbd({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "inline-flex min-h-[22px] min-w-[22px] items-center justify-center rounded-sm border border-border bg-muted px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-ui-xs font-medium leading-none text-muted-foreground select-none whitespace-nowrap",
        className,
      )}
      {...props}
    />
  );
}

export { Kbd };
