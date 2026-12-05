//! shadcn/ui Popover primitives backed by Radix Popover.

import * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";
import { useSuspendNativeViews } from "@/hooks/nativeViewSuspend";

const PopoverHiddenContext = React.createContext(false);

/**
 * Marks a kept-alive subtree as hidden (`display: none` / `visibility: hidden`) so any open
 * portaled Popover inside it closes immediately instead of jumping to (0, 0) when its anchor
 * loses layout.
 */
function PopoverHiddenBoundary({
  hidden,
  children,
}: {
  hidden: boolean;
  children: React.ReactNode;
}) {
  const parentHidden = React.useContext(PopoverHiddenContext);
  return (
    <PopoverHiddenContext.Provider value={parentHidden || hidden}>
      {children}
    </PopoverHiddenContext.Provider>
  );
}

function Popover({
  open,
  defaultOpen,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  const hidden = React.useContext(PopoverHiddenContext);
  const isControlled = open !== undefined;
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen ?? false);
  const currentOpen = isControlled ? open : uncontrolledOpen;
  const onOpenChangeRef = React.useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  React.useEffect(() => {
    if (!hidden || !currentOpen) return;
    if (!isControlled) setUncontrolledOpen(false);
    onOpenChangeRef.current?.(false);
  }, [hidden, currentOpen, isControlled]);

  const handleOpenChange = (next: boolean) => {
    if (hidden && next) return;
    if (!isControlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  return (
    <PopoverPrimitive.Root
      open={hidden ? false : currentOpen}
      onOpenChange={handleOpenChange}
      {...props}
    />
  );
}

const PopoverTrigger = PopoverPrimitive.Trigger;
const PopoverAnchor = PopoverPrimitive.Anchor;

const PopoverContent = React.forwardRef<
  React.ComponentRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = "center", sideOffset = 4, ...props }, ref) => {
  useSuspendNativeViews(true);
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        ref={ref}
        align={align}
        sideOffset={sideOffset}
        data-slot="popover-content"
        className={cn(
          "z-[1250] w-72 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-[var(--sh-shadow-md)] outline-none",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
});
PopoverContent.displayName = "PopoverContent";

export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor, PopoverHiddenBoundary };
