import React, { useEffect, useRef, useState } from "react";

export function useDraggableDialog(disabled = false) {
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    if (disabled) {
      setOffset({ x: 0, y: 0 });
      return;
    }
    const onMove = (e: MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const nextX = d.origX + (e.clientX - d.startX);
      const nextY = d.origY + (e.clientY - d.startY);
      const maxX = Math.max(120, Math.round(window.innerWidth * 0.45));
      const maxY = Math.max(100, Math.round(window.innerHeight * 0.42));
      setOffset({
        x: Math.max(-maxX, Math.min(maxX, nextX)),
        y: Math.max(-maxY, Math.min(maxY, nextY)),
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [disabled]);

  const onHeaderMouseDown = (e: React.MouseEvent) => {
    if (disabled || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, input, select, textarea, a, label")) return;
    e.preventDefault();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const dragStyle: React.CSSProperties | undefined =
    !disabled && (offset.x !== 0 || offset.y !== 0)
      ? { transform: `translate(${offset.x}px, ${offset.y}px)` }
      : undefined;

  return { dragStyle, onHeaderMouseDown };
}

export function useEscapeToClose(onClose: () => void, enabled = true) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
