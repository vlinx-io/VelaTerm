//! In-terminal search bar, opened with Cmd/Ctrl+F, that searches the active terminal.

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { useT } from "../../i18n";
import { useTermStore } from "../../store/termStore";
import { clearSearch, findNext, findPrevious } from "../../terminal/registry";

export function SearchBar() {
  const t = useT();
  const activeSessionId = useTermStore((s) => s.activeSessionId);
  const closeSearch = useTermStore((s) => s.closeSearch);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const doNext = () => {
    if (activeSessionId && query) findNext(activeSessionId, query);
  };
  const doPrev = () => {
    if (activeSessionId && query) findPrevious(activeSessionId, query);
  };
  const close = () => {
    if (activeSessionId) clearSearch(activeSessionId);
    closeSearch();
  };

  return (
    <div className="absolute right-3.5 top-2 z-20 flex items-center gap-1.5 rounded-lg border border-border bg-popover p-1.5 shadow-[var(--sh-shadow-md)]">
      <Input
        ref={inputRef}
        className="h-[var(--sh-ctrl-h-sm,26px)] w-[186px] px-2 text-ui-sm"
        placeholder={t("search.placeholder")}
        value={query}
        onChange={(e) => {
          const v = e.target.value;
          setQuery(v);
          if (activeSessionId && v) findNext(activeSessionId, v);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter") {
            e.preventDefault();
            e.shiftKey ? doPrev() : doNext();
          } else if (e.key === "Escape") {
            e.preventDefault();
            close();
          }
        }}
      />
      <Button type="button" variant="outline" size="icon-sm" onClick={doPrev} title={t("common.prev")} aria-label={t("common.prev")}>
        <ArrowUp className="size-3.5" />
      </Button>
      <Button type="button" variant="outline" size="icon-sm" onClick={doNext} title={t("common.next")} aria-label={t("common.next")}>
        <ArrowDown className="size-3.5" />
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" onClick={close} title={t("common.close")} aria-label={t("common.close")}>
        <X className="size-3.5" />
      </Button>
    </div>
  );
}
