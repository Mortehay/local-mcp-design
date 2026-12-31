interface Props {
  scale: number;
  isFit: boolean;
  fitLabel: string;
  onStep: (direction: 1 | -1) => void;
  onFull: () => void;
  onFit: () => void;
}

export function ZoomButtons({ scale, isFit, fitLabel, onStep, onFull, onFit }: Props) {
  const percent = `${Math.round(scale * 100)}%`;
  return (
    <>
      <button className="icon" onClick={() => onStep(-1)} aria-label="Zoom out" title="Zoom out (-)"><i className="codicon codicon-zoom-out" /></button>
      <button className="icon zoom" onClick={onFull} aria-label={`Zoom is ${percent}. Show at 100%`} title="Show at 100% (1)">{percent}</button>
      <button className="icon" onClick={() => onStep(1)} aria-label="Zoom in" title="Zoom in (+)"><i className="codicon codicon-zoom-in" /></button>
      <button className="icon" onClick={onFit} aria-pressed={isFit} aria-label={fitLabel} title="Fit (0)"><i className="codicon codicon-screen-normal" /></button>
    </>
  );
}

/** Zooms with + - 0 and 1. Returns whether the key was one of them. */
export function zoomByKey(key: string, { onStep, onFull, onFit }: Pick<Props, "onStep" | "onFull" | "onFit">): boolean {
  if (key === "+" || key === "=") onStep(1);
  else if (key === "-") onStep(-1);
  else if (key === "0") onFit();
  else if (key === "1") onFull();
  else return false;
  return true;
}
