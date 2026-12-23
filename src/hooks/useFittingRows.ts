"use client";

import { useLayoutEffect, useRef, useState } from "react";

const ROW_GAP_PX = 6;
const DEFAULT_ROW_PX = 42;

/**
 * How many equal rows fit in the free height of a box, never fewer than `minRows`.
 * Attach `ref` to the box; its rows must be the `li` elements inside it.
 */
export function useFittingRows<T extends HTMLElement>(minRows: number, itemCount: number) {
  const ref = useRef<T>(null);
  const [rows, setRows] = useState(minRows);
  const [rowHeight, setRowHeight] = useState(DEFAULT_ROW_PX);
  const hasItems = itemCount > 0;

  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;

    const measure = () => {
      const row = box.querySelector("li")?.offsetHeight || DEFAULT_ROW_PX;
      setRowHeight(row);
      setRows(Math.max(minRows, Math.floor((box.clientHeight + ROW_GAP_PX) / (row + ROW_GAP_PX))));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [minRows, hasItems]);

  const reserved = Math.min(minRows, Math.max(itemCount, 1));
  const minHeight = reserved * rowHeight + (reserved - 1) * ROW_GAP_PX;

  return { ref, rows, minHeight };
}
