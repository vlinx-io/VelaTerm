//! Brief notice that a paste was abandoned because the clipboard source is not responding. App mounts exactly
//! one global instance.

import { useEffect, useState } from "react";
import { useT } from "../i18n";
import { onClipboardUnresponsive } from "../platform/clipboardStall";
import { Alert } from "./ui/alert";

const VISIBLE_MS = 5000;

export function ClipboardNotice() {
  const tt = useT();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = onClipboardUnresponsive(() => {
      setVisible(true);
      clearTimeout(timer);
      timer = setTimeout(() => setVisible(false), VISIBLE_MS);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  if (!visible) return null;
  return (
    <Alert
      role="status"
      variant="destructive"
      className="pointer-events-none fixed left-1/2 top-11 z-[9999] w-auto max-w-[80%] -translate-x-1/2 border-transparent bg-destructive px-3.5 py-1.5 text-[12px] text-destructive-foreground shadow-[var(--sh-shadow-md)]"
    >
      {tt("clipboard.unresponsive")}
    </Alert>
  );
}
