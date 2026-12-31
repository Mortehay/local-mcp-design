import { type PointerEvent, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Size } from "./geometry";

/** A shorter drag than this, in CSS pixels, is taken for a click. */
export const MIN_DRAG = 4;

export function usePaneSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>();
  useLayoutEffect(() => {
    const pane = ref.current!;
    const measure = () => setSize({ width: pane.offsetWidth, height: pane.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(pane);
    return () => observer.disconnect();
  }, []);
  return { ref, size };
}

/** Zooms with Ctrl and the wheel. factor is how much larger the content gets. */
export function useWheelZoom(pane: RefObject<HTMLDivElement | null>, onZoom: (factor: number, at: WheelEvent) => void) {
  const zoom = useRef(onZoom);
  zoom.current = onZoom;
  useEffect(() => {
    const target = pane.current!;
    const listen = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom.current(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.002)), e);
    };
    target.addEventListener("wheel", listen, { passive: false });
    return () => target.removeEventListener("wheel", listen);
  }, []);
}

/** Moves the content of a scrolling area with the pointer. A click on a button inside still works. */
export function dragToScroll(e: PointerEvent<HTMLDivElement>) {
  if (e.button !== 0) return;
  const area = e.currentTarget;
  let { clientX: x, clientY: y } = e;
  let isDragging = false;
  const stop = () => {
    area.onpointermove = area.onpointerup = area.onlostpointercapture = null;
  };
  area.onpointermove = (move) => {
    if (!(move.buttons & 1)) return stop();
    if (!isDragging && Math.hypot(move.clientX - x, move.clientY - y) < MIN_DRAG) return;
    // The capture also keeps the button under the pointer from being clicked.
    if (!isDragging) area.setPointerCapture(move.pointerId);
    isDragging = true;
    area.scrollBy({ left: x - move.clientX, top: y - move.clientY, behavior: "instant" });
    ({ clientX: x, clientY: y } = move);
  };
  area.onpointerup = area.onlostpointercapture = stop;
}
