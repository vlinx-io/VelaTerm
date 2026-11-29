//! Dismissible notice shown when the Electron desktop shell automatically restarted the local
//! background service after an unexpected exit. Stays visible until dismissed so the user sees it
//! even if they return to the window later.

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useT } from "../i18n";
import { platform } from "../platform";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";

export function ServiceRestartNotice() {
  const tt = useT();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let active = true;
    void platform.window
      .takeServiceRestartNotice()
      .then((restarted) => {
        if (active && restarted) setVisible(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!visible) return null;
  return (
    <Alert
      variant="destructive"
      className="fixed left-1/2 top-11 z-[9998] w-auto max-w-[80%] -translate-x-1/2 items-center gap-2.5 bg-destructive text-destructive-foreground border-transparent shadow-[var(--sh-shadow-md)]"
    >
      <span className="text-[12px]">{tt("service.restartedNotice")}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={tt("common.close")}
        onClick={() => setVisible(false)}
        className="text-destructive-foreground/90 hover:bg-white/15 hover:text-destructive-foreground"
      >
        <X className="size-3.5" />
      </Button>
    </Alert>
  );
}
