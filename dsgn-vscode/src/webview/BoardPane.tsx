import type { Viewport } from "@dsgn/core/schema";
import { type KeyboardEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ScreenView } from "../messages";
import { type Board, keepInPlace, LABEL, layOut, MIN_SCALE } from "./board";
import { clampScale, nextStep, type Point, type Zoom } from "./geometry";
import { OpenNotes } from "./OpenNotes";
import { dragToScroll, usePaneSize, useWheelZoom } from "./pane";
import { Status } from "./Status";
import { ZoomButtons, zoomByKey } from "./ZoomButtons";

interface Props {
  screens: ScreenView[];
  viewport: Viewport;
  /** The screen that was open last. */
  chosen: string;
  zoom: Zoom;
  onZoom: (zoom: Zoom) => void;
  /** Where the board was scrolled to when it was last shown. */
  start: Point;
  onMove: (scroll: Point) => void;
  onOpen: (id: string) => void;
}

export function BoardPane({ screens, viewport, chosen, zoom, onZoom, start, onMove, onOpen }: Props) {
  const { ref: pane, size } = usePaneSize();
  const board = useMemo(() => {
    const images = screens.map(({ id, image }) => ({ id, image: image && "src" in image ? image.size : undefined }));
    return size && layOut(images, viewport, size, zoom);
  }, [screens, viewport, size, zoom]);

  /** Kept apart from the element, because the browser moves that one as soon as the content shrinks. */
  const scroll = useRef(start);
  const shown = useRef<Board>(undefined);
  /** The point of the pane that must stay where it is when the scale changes. */
  const anchor = useRef<Point>(undefined);
  useLayoutEffect(() => {
    if (!board || !size) return;
    const at = anchor.current ?? { x: size.width / 2, y: size.height / 2 };
    const { x, y } = shown.current ? keepInPlace(shown.current, board, scroll.current, at) : scroll.current;
    pane.current!.scrollTo({ left: x, top: y, behavior: "instant" });
    scroll.current = { x: pane.current!.scrollLeft, y: pane.current!.scrollTop };
    shown.current = board;
    anchor.current = undefined;
  }, [board]);

  const report = useRef(onMove);
  report.current = onMove;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const scrolled = () => {
    scroll.current = { x: pane.current!.scrollLeft, y: pane.current!.scrollTop };
    clearTimeout(timer.current);
    timer.current = setTimeout(() => report.current(scroll.current), 200);
  };
  useEffect(() => () => {
    clearTimeout(timer.current);
    report.current(scroll.current);
  }, []);

  const scale = board?.scale ?? 1;
  const zoomTo = (next: number, at?: { clientX: number; clientY: number }) => {
    const box = pane.current!.getBoundingClientRect();
    anchor.current = at && { x: at.clientX - box.left, y: at.clientY - box.top };
    onZoom(clampScale(next, MIN_SCALE));
  };
  useWheelZoom(pane, (factor, at) => zoomTo(scale * factor, at));
  const zooming = { onStep: (direction: 1 | -1) => zoomTo(nextStep(scale, direction, MIN_SCALE)), onFull: () => zoomTo(1), onFit: () => onZoom("fit") };
  const press = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (zoomByKey(e.key, zooming)) e.preventDefault();
  };

  return (
    <main className="mockup-pane" onKeyDown={press}>
      <div className="toolbar" role="toolbar" aria-label="Zoom">
        <span className="cut title">All screens</span>
        <ZoomButtons scale={scale} isFit={zoom === "fit"} fitLabel="Fit all screens in the window" {...zooming} />
      </div>
      <div className="board" ref={pane} tabIndex={0} role="region" aria-label="All screens" onPointerDown={dragToScroll} onScroll={scrolled}>
        {board && (
          <ul style={{ width: board.width, height: board.height }}>
            {screens.map((screen, i) => {
              const { x, y, w, h } = board.tiles[i]!.box;
              return (
                <li key={screen.id} style={{ left: x, top: y, width: w }}>
                  <button className="tile" aria-current={screen.id === chosen || undefined} title={screen.title} onClick={() => onOpen(screen.id)}>
                    <Picture screen={screen} height={h} />
                    <span className="label" style={{ height: LABEL }}>
                      <span className="cut">{screen.title}</span>
                      <span className="state"><Status status={screen.status} /><OpenNotes count={screen.openNotes} /></span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}

function Picture({ screen: { image }, height }: { screen: ScreenView; height: number }) {
  const [failed, setFailed] = useState<string>();
  const src = image && "src" in image ? image.src : undefined;
  if (src && failed !== src) return <img src={src} alt="" loading="lazy" decoding="async" draggable={false} style={{ height }} onError={() => setFailed(src)} />;
  const problem = image && ("problem" in image ? image.problem : "The file can't be shown as an image.");
  return (
    <span className="no-image muted" style={{ height }}>
      {problem ? <><i className="codicon codicon-warning" aria-hidden />{problem}</> : "No image yet"}
    </span>
  );
}
