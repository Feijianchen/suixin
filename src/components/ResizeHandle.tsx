import React, { useRef } from "react";

interface ResizeHandleProps {
  direction: "horizontal" | "vertical"; // horizontal = drags left/right (vertical bar), vertical = drags up/down (horizontal bar)
  onDelta: (deltaPx: number) => void;
  onDragEnd?: () => void;
  onReset?: () => void;
  title?: string;
}

export const ResizeHandle: React.FC<ResizeHandleProps> = ({
  direction,
  onDelta,
  onDragEnd,
  onReset,
  title = "拖动调整大小（双击恢复默认）",
}) => {
  const draggingRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    draggingRef.current = true;
    let lastPos = direction === "horizontal" ? e.clientX : e.clientY;
    document.body.style.userSelect = "none";
    document.body.style.cursor =
      direction === "horizontal" ? "col-resize" : "row-resize";

    const handleMove = (ev: PointerEvent) => {
      if (!draggingRef.current) return;
      const curPos = direction === "horizontal" ? ev.clientX : ev.clientY;
      const delta = curPos - lastPos;
      if (delta !== 0) {
        lastPos = curPos;
        onDelta(delta);
      }
    };

    const handleUp = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      onDragEnd?.();
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  if (direction === "horizontal") {
    return (
      <div
        role="separator"
        aria-orientation="vertical"
        title={title}
        onPointerDown={handlePointerDown}
        onDoubleClick={onReset}
        className="group relative z-20 flex w-[6px] shrink-0 cursor-col-resize items-center justify-center bg-transparent select-none -mx-[2.5px]"
      >
        <div className="h-full w-px bg-slate-200/85 transition-all group-hover:w-[2px] group-hover:bg-sky-400 dark:bg-slate-800/90 dark:group-hover:bg-sky-500" />
        <div className="pointer-events-none absolute h-8 w-1 rounded-full bg-sky-400/0 transition group-hover:bg-sky-400/80 dark:group-hover:bg-sky-400/80" />
      </div>
    );
  }

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      title={title}
      onPointerDown={handlePointerDown}
      onDoubleClick={onReset}
      className="group relative z-20 flex h-[7px] w-full shrink-0 cursor-row-resize items-center justify-center bg-transparent select-none -my-[3px]"
    >
      <div className="h-px w-full bg-slate-200/80 transition-all group-hover:h-[2px] group-hover:bg-sky-400 dark:bg-slate-800/90 dark:group-hover:bg-sky-500" />
      <div className="pointer-events-none absolute h-1 w-9 rounded-full bg-sky-400/0 transition group-hover:bg-sky-400/80" />
    </div>
  );
};
