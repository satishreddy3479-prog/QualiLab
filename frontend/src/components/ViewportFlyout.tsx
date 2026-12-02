import React, { useLayoutEffect, useRef, useState } from "react";

export interface FlyoutAnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

interface Props {
  anchorRect: FlyoutAnchorRect;
  /**
   * "flyout": opens sideways to the right of anchorRect (flips left if needed),
   *   clamped vertically so tall submenus never overflow top or bottom.
   * "point": opens from cursor coordinate (anchorRect.left, anchorRect.top)
   *   and flips left/up when near the viewport edge.
   * "below": opens below top-bar trigger (anchorRect.left, anchorRect.bottom + 2),
   *   clamped horizontally and vertically within viewport.
   */
  align?: "flyout" | "point" | "below";
  minWidth?: number;
  zIndex?: number;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onScroll?: () => void;
  children: React.ReactNode;
}

export const ViewportFlyout: React.FC<Props> = ({
  anchorRect,
  align = "flyout",
  minWidth = 245,
  zIndex = 140,
  className = "menu-submenu",
  onClick,
  onScroll,
  children,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; maxHeight: number }>(() => {
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const margin = 8;
    const availH = Math.max(140, vh - margin * 2);
    const estW = Math.min(vw - margin * 2, minWidth);
    const initLeft =
      align === "flyout"
        ? Math.max(margin, Math.min(anchorRect.right - 4, vw - estW - margin))
        : Math.max(margin, Math.min(anchorRect.left, vw - estW - margin));
    const rawTop =
      align === "below"
        ? anchorRect.bottom + 2
        : align === "point"
          ? anchorRect.top
          : anchorRect.top - 4;
    const initTop = Math.max(margin, Math.min(rawTop, vh - margin - 140));
    return {
      top: initTop,
      left: initLeft,
      maxHeight: align === "below" ? Math.max(140, vh - initTop - margin) : availH,
    };
  });

  useLayoutEffect(() => {
    const update = () => {
      const el = ref.current;
      if (!el) return;
      const margin = 8;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = Math.min(vw - margin * 2, Math.max(el.offsetWidth || minWidth, minWidth));
      const naturalH = el.scrollHeight + 4;

      let left: number;
      if (align === "flyout") {
        left = anchorRect.right - 4;
        if (left + w > vw - margin) {
          const flippedLeft = anchorRect.left - w + 4;
          left = flippedLeft >= margin ? flippedLeft : Math.max(margin, vw - w - margin);
        }
        left = Math.max(margin, left);
      } else if (align === "point") {
        left = anchorRect.left;
        if (left + w > vw - margin) {
          left = anchorRect.left - w;
        }
        left = Math.max(margin, Math.min(left, vw - w - margin));
      } else {
        left = Math.max(margin, Math.min(anchorRect.left, vw - w - margin));
      }

      let maxHeight: number;
      let top: number;
      if (align === "below") {
        top = Math.max(margin, anchorRect.bottom + 2);
        maxHeight = Math.max(140, vh - top - margin);
      } else if (align === "point") {
        maxHeight = Math.max(140, vh - margin * 2);
        const h = Math.min(naturalH || maxHeight, maxHeight);
        top = anchorRect.top;
        if (top + h > vh - margin) {
          const flippedUp = anchorRect.top - h;
          top = flippedUp >= margin ? flippedUp : Math.max(margin, vh - h - margin);
        }
        top = Math.max(margin, top);
      } else {
        maxHeight = Math.max(140, vh - margin * 2);
        const h = Math.min(naturalH || maxHeight, maxHeight);
        top = anchorRect.top - 4;
        if (top + h > vh - margin) {
          top = vh - h - margin;
        }
        top = Math.max(margin, top);
      }

      setPos((prev) =>
        prev.top === top && prev.left === left && prev.maxHeight === maxHeight
          ? prev
          : { top, left, maxHeight }
      );
    };

    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [anchorRect, align, minWidth, children]);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        position: "fixed",
        top: pos.top,
        left: pos.left,
        right: "auto",
        bottom: "auto",
        minWidth,
        maxWidth: "calc(100vw - 16px)",
        maxHeight: pos.maxHeight,
        overflowY: "auto",
        zIndex,
      }}
      onClick={onClick}
      onScroll={onScroll}
    >
      {children}
    </div>
  );
};
