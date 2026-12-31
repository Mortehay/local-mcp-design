import type { Viewport } from "@dsgn/core/schema";
import { type KeyboardEvent, type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Image as Mockup, ScreenView } from "../messages";
import { type Draft, needsNewBox } from "./drafts";
import { type Box, boxBetween, clampScale, middleBox, nextStep, placeBox, scaleOf, type Size, type Zoom } from "./geometry";
import { KIND } from "./kinds";
import { NoteForm } from "./NoteForm";
import { splitNotes } from "./notes";

/** The image that is shown: the screen's current one or an earlier one. */
export interface Shown {
  id: string | undefined;
  image: Mockup | null;
  isEarlier: boolean;
}

interface Props {
  screen: ScreenView;
  shown: Shown;
  onShow: (mockupId: string | undefined) => void;
  viewport: Viewport;
  zoom: Zoom;
  onZoom: (zoom: Zoom) => void;
  selectedNote: string | undefined;
  onSelectNote: (id: string | undefined) => void;
  draft: Draft | undefined;
  onDraft: (draft: Draft | undefined) => void;
  onSave: (size: Size) => Promise<string | undefined>;
}

/** A shorter drag than this, in CSS pixels, is taken for a click. */
const MIN_DRAG = 4;

interface Loaded extends Size { src: string }

/** The last image that loaded, so the old one stays in view while a changed file loads. */
function useImage(src: string | undefined) {
  const [loaded, setLoaded] = useState<Loaded>();
  const [failed, setFailed] = useState<string>();
  useEffect(() => {
    if (!src) return;
    const image = new Image();
    image.onload = () => setLoaded({ src, width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => setFailed(src);
    image.src = src;
    return () => {
      image.onload = image.onerror = null;
    };
  }, [src]);
  return { loaded: src ? loaded : undefined, hasFailed: src !== undefined && failed === src };
}

function usePaneSize() {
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

export function MockupPane({ screen, shown, onShow, viewport, zoom, onZoom, selectedNote, onSelectNote, draft, onDraft, onSave }: Props) {
  const { image, isEarlier } = shown;
  const { loaded, hasFailed } = useImage(image && "src" in image ? image.src : undefined);
  const { ref: pane, size: paneSize } = usePaneSize();
  const stage = useRef<HTMLDivElement>(null);
  /** The image point that must stay under the pointer when the scale changes. */
  const anchor = useRef<{ x: number; y: number; clientX: number; clientY: number }>(null);

  const problem = image && "problem" in image ? image.problem : hasFailed ? "The file can't be shown as an image." : undefined;
  const size = problem ? undefined : image ? loaded : viewport;
  const scale = size && paneSize ? scaleOf(zoom, size, paneSize) : 1;

  const zoomTo = (next: number, at?: { clientX: number; clientY: number }) => {
    const box = pane.current!.getBoundingClientRect();
    const { clientX, clientY } = at ?? { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
    const from = stage.current?.getBoundingClientRect();
    if (from) anchor.current = { x: (clientX - from.left) / scale, y: (clientY - from.top) / scale, clientX, clientY };
    onZoom(clampScale(next));
  };
  useLayoutEffect(() => {
    if (!anchor.current || !stage.current) return;
    const { x, y, clientX, clientY } = anchor.current;
    const now = stage.current.getBoundingClientRect();
    pane.current!.scrollBy({ left: now.left + x * scale - clientX, top: now.top + y * scale - clientY, behavior: "instant" });
    anchor.current = null;
  }, [scale]);

  const wheel = useRef<(e: WheelEvent) => void>(null);
  wheel.current = (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    zoomTo(scale * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.002)), e);
  };
  useEffect(() => {
    const target = pane.current!;
    const listen = (e: WheelEvent) => wheel.current!(e);
    target.addEventListener("wheel", listen, { passive: false });
    return () => target.removeEventListener("wheel", listen);
  }, []);

  useEffect(() => {
    if (selectedNote) stage.current?.querySelector(`[data-note="${selectedNote}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selectedNote, loaded === undefined]);

  const [isDrawing, setDrawing] = useState(false);
  const [rubber, setRubber] = useState<Box>();
  const finishDrawing = (box: Box) => {
    setDrawing(false);
    onDraft({ note: "", kind: "code", ...draft, box, mockupId: screen.mockupId });
  };
  const stopWriting = () => {
    setDrawing(false);
    onDraft(undefined);
    pane.current?.focus();
  };
  const save = async () => {
    const problem = await onSave(size ?? viewport);
    if (!problem) pane.current?.focus();
    return problem;
  };
  const draw = (e: PointerEvent<HTMLDivElement>) => {
    const area = e.currentTarget;
    const pointOf = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
      const origin = stage.current!.getBoundingClientRect();
      return { x: (clientX - origin.left) / scale, y: (clientY - origin.top) / scale };
    };
    const start = pointOf(e);
    let box: Box | undefined;
    area.setPointerCapture(e.pointerId);
    area.onpointermove = (move) => {
      box = boxBetween(start, pointOf(move), size!);
      setRubber(box);
    };
    area.onpointerup = () => {
      if (box && box.w * scale >= MIN_DRAG && box.h * scale >= MIN_DRAG) finishDrawing(box);
    };
    area.onlostpointercapture = () => {
      area.onpointermove = area.onpointerup = null;
      setRubber(undefined);
    };
  };

  const pan = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (isDrawing && size) return draw(e);
    if ((e.target as Element).closest("button")) return;
    onSelectNote(undefined);
    const area = e.currentTarget;
    let { clientX: x, clientY: y } = e;
    area.setPointerCapture(e.pointerId);
    area.onpointermove = (move) => {
      area.scrollBy({ left: x - move.clientX, top: y - move.clientY, behavior: "instant" });
      ({ clientX: x, clientY: y } = move);
    };
    area.onlostpointercapture = () => {
      area.onpointermove = null;
    };
  };
  const press = (e: KeyboardEvent) => {
    if (!size || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") zoomTo(nextStep(scale, 1));
    else if (e.key === "-") zoomTo(nextStep(scale, -1));
    else if (e.key === "0") onZoom("fit");
    else if (e.key === "1") zoomTo(1);
    else if (e.key === "n" && !draft && !isEarlier) setDrawing(true);
    else if (e.key === "Escape" && isDrawing) setDrawing(false);
    else if (e.key === "Escape") onSelectNote(undefined);
    else return;
    e.preventDefault();
  };

  const notes = splitNotes(screen.annotations, shown.id).here.filter((n) => isEarlier || n.id !== draft?.original?.id);
  const shownBox = rubber ?? (draft && !isEarlier && !needsNewBox(draft, screen.mockupId) && !isDrawing ? draft.box : undefined);
  return (
    <main className="mockup-pane" onKeyDown={press}>
      <div className="toolbar" role="toolbar" aria-label="Zoom">
        <span className="cut path" title={image?.path}>{image?.path ?? "No image yet"}</span>
        {screen.previousMockups.length > 0 && (
          <select aria-label="Image" value={isEarlier ? shown.id : ""} onChange={(e) => onShow(e.target.value || undefined)}>
            <option value="">Current image</option>
            {screen.previousMockups.map((m, i) => <option key={m.id} value={m.id}>Image {i + 1}</option>).reverse()}
          </select>
        )}
        {size && !isEarlier && <button className="icon worded" aria-pressed={isDrawing} disabled={draft !== undefined} onClick={() => setDrawing(!isDrawing)} title="Add note (n)"><i className="codicon codicon-add" aria-hidden />Add note</button>}
        {size && <span className="muted">{size.width} × {size.height}</span>}
        {size && (
          <>
            <button className="icon" onClick={() => zoomTo(nextStep(scale, -1))} aria-label="Zoom out" title="Zoom out (-)"><i className="codicon codicon-zoom-out" /></button>
            <button className="icon zoom" onClick={() => zoomTo(1)} aria-label={`Zoom is ${Math.round(scale * 100)}%. Show at 100%`} title="Show at 100% (1)">{Math.round(scale * 100)}%</button>
            <button className="icon" onClick={() => zoomTo(nextStep(scale, 1))} aria-label="Zoom in" title="Zoom in (+)"><i className="codicon codicon-zoom-in" /></button>
            <button className="icon" onClick={() => onZoom("fit")} aria-pressed={zoom === "fit"} aria-label="Fit the image in the window" title="Fit (0)"><i className="codicon codicon-screen-normal" /></button>
          </>
        )}
      </div>
      {isEarlier && <p className="notice"><i className="codicon codicon-history" aria-hidden />Earlier image, read-only.<button className="link" onClick={() => onShow(undefined)}>Show the current image</button></p>}
      {problem && <p className="notice" role="alert"><i className="codicon codicon-warning" aria-hidden />{problem} <span className="path">{image?.path}</span></p>}
      {isDrawing && (
        <p className="notice" role="status">
          Drag a box on the image.
          {!draft && <button className="link" onClick={() => finishDrawing(middleBox(size!))}>Type its numbers instead</button>}
          <button className="link" onClick={() => setDrawing(false)}>Cancel</button>
        </p>
      )}
      <div className={`scroll ${isDrawing ? "drawing" : ""}`} ref={pane} tabIndex={0} role="region" aria-label={`Mockup of ${screen.title}`} onPointerDown={pan}>
        {size && (
          <div className={`stage ${image ? "" : "outline"}`} ref={stage} style={{ width: size.width * scale, height: size.height * scale }}>
            {loaded ? <img src={loaded.src} alt={`Mockup of ${screen.title}`} draggable={false} /> : <p className="muted">No image yet. This is the size of the screen.</p>}
            {notes.map(({ id, number, box, note, kind, resolved }) => (
              <button
                key={id} data-note={id} style={placeBox(box, scale)} aria-pressed={id === selectedNote} title={note}
                className={`box ${kind} ${resolved ? "resolved" : ""}`}
                aria-label={`${KIND[kind].label} ${number}${resolved ? ", resolved" : ""}: ${note}`}
                onClick={() => onSelectNote(id === selectedNote ? undefined : id)}
              >
                <span className="tag"><i className={`codicon codicon-${KIND[kind].icon}`} />{number}</span>
              </button>
            ))}
            {shownBox && Object.values(shownBox).every(Number.isFinite) && <div className={`box draft ${draft?.kind ?? "code"}`} style={placeBox(shownBox, scale)} />}
          </div>
        )}
      </div>
      {draft && (size || problem) && !isDrawing && !(isEarlier && draft.box) && (
        <NoteForm draft={draft} mockupId={screen.mockupId} size={size} pane={pane} onChange={onDraft} onRedraw={() => setDrawing(true)} onCancel={stopWriting} onSave={save} />
      )}
    </main>
  );
}
