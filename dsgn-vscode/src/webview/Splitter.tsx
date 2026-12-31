import type { KeyboardEvent, PointerEvent } from "react";

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  /** The direction in which dragging makes the pane wider. */
  grows: "left" | "right";
  onChange: (value: number) => void;
}

const KEY_STEP = 16;

export function Splitter({ label, value, min, max, grows, onChange }: Props) {
  const sign = grows === "right" ? 1 : -1;
  const set = (next: number) => onChange(Math.round(Math.min(max, Math.max(min, next))));

  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const bar = e.currentTarget;
    const start = e.clientX;
    bar.setPointerCapture(e.pointerId);
    bar.onpointermove = (move) => set(value + sign * (move.clientX - start));
    bar.onlostpointercapture = () => {
      bar.onpointermove = null;
    };
  };
  const press = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") set(value + sign * KEY_STEP);
    else if (e.key === "ArrowLeft") set(value - sign * KEY_STEP);
    else return;
    e.preventDefault();
  };
  return (
    <div
      className="splitter" role="separator" aria-orientation="vertical" aria-label={label} tabIndex={0}
      aria-valuenow={value} aria-valuemin={min} aria-valuemax={max} onPointerDown={drag} onKeyDown={press}
    />
  );
}
