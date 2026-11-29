//! Draggable divider that reports the pixel delta for each mouse movement.

import { useT } from "../i18n";

interface SplitterProps {
  onDrag: (delta: number) => void;
  axis?: "x" | "y";
  onDragStart?: () => void;
  onDragEnd?: (totalDelta: number) => void;
}

export function Splitter({ onDrag, axis = "x", onDragStart, onDragEnd }: SplitterProps) {
  const t = useT();
  const vertical = axis === "y";
  const cursor = vertical ? "row-resize" : "col-resize";
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    let last = vertical ? e.clientY : e.clientX;
    const start = last;
    // A preview iframe takes the pointer as soon as the cursor crosses it, and window mousemove then
    // stops arriving: the drag would freeze mid-way. `splitting` makes those elements transparent
    // to the pointer for the duration of the drag.
    document.body.classList.add("splitting");
    document.body.style.cursor = cursor;
    onDragStart?.();
    const onMove = (ev: MouseEvent) => {
      const next = vertical ? ev.clientY : ev.clientX;
      onDrag(next - last);
      last = next;
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("blur", onUp);
      document.body.classList.remove("splitting");
      document.body.style.cursor = "";
      onDragEnd?.(last - start);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    // Releasing outside the window fires no mouseup here; without this the page would stay in
    // `splitting` and its previews would keep ignoring the pointer.
    window.addEventListener("blur", onUp);
  };

  return (
    <div
      className="vlx-splitter"
      onMouseDown={handleMouseDown}
      style={
        vertical
          ? {
              height: "var(--splitter-size, 5px)",
              flex: "0 0 auto",
              cursor,
              background: "transparent",
              position: "relative",
              zIndex: 5,
            }
          : {
              width: 1,
              flex: "0 0 auto",
              cursor,
              background: "var(--border)",
              position: "relative",
              zIndex: 5,
            }
      }
      title={t("splitter.dragToResize")}
    >
      {vertical && (
        <div
          style={{
            position: "absolute",
            top: "50%",
            transform: "translateY(-50%)",
            left: 0,
            right: 0,
            height: 1,
            background: "var(--splitter-line, var(--border))",
            transition: "background .12s",
          }}
        />
      )}
    </div>
  );
}
