//! Class-name merging utility used by all shadcn/ui components.

import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        "text-ui-2xs",
        "text-ui-xs",
        "text-ui-sm",
        "text-ui",
        "text-ui-md",
        "text-ui-lg",
        "text-ui-xl",
        "text-ui-2xl",
      ],
    },
  },
});

/** Merge conditional class values and resolve conflicting Tailwind utilities. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
