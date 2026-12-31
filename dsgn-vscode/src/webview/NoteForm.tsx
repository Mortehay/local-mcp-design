import type { NoteKind } from "@dsgn/core/schema";
import { type FormEvent, type KeyboardEvent, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type Draft, needsNewBox } from "./drafts";
import { type Box, boxProblem, type Size } from "./geometry";
import { KIND } from "./kinds";
import { Problem } from "./Problem";

interface Props {
  draft: Draft;
  mockupId: string | undefined;
  /** Unknown when the image can't be shown; the box can't be changed then. */
  size: Size | undefined;
  /** The form stays next to the draft's box, inside this pane. */
  pane: RefObject<HTMLDivElement | null>;
  onChange: (draft: Draft) => void;
  onRedraw: () => void;
  onCancel: () => void;
  /** Resolves to what went wrong, if anything. */
  onSave: () => Promise<string | undefined>;
}

const GAP = 8;
const SIDES: [keyof Box, string][] = [["x", "X"], ["y", "Y"], ["w", "Width"], ["h", "Height"]];

function useBeside(form: RefObject<HTMLFormElement | null>, pane: RefObject<HTMLDivElement | null>) {
  const place = () => {
    if (!form.current || !pane.current) return;
    const area = pane.current.getBoundingClientRect();
    const box = pane.current.querySelector('.box.draft, .box[aria-pressed="true"]')?.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = form.current;
    const keep = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
    const below = (box?.bottom ?? area.top) + GAP;
    const top = box && below + height > area.bottom - GAP && box.top - GAP - height >= area.top ? box.top - GAP - height : below;
    form.current.style.left = `${keep(box?.left ?? area.left, area.left + GAP, area.right - GAP - width)}px`;
    form.current.style.top = `${keep(top, area.top + GAP, area.bottom - GAP - height)}px`;
  };
  useLayoutEffect(place);
  useEffect(() => {
    const area = pane.current!;
    const observer = new ResizeObserver(place);
    observer.observe(area);
    area.addEventListener("scroll", place);
    return () => {
      observer.disconnect();
      area.removeEventListener("scroll", place);
    };
  }, []);
}

export function NoteForm({ draft, mockupId, size, pane, onChange, onRedraw, onCancel, onSave }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<string>();
  const [isSaving, setSaving] = useState(false);
  useBeside(form, pane);

  const { note, kind, box, original } = draft;
  const outdated = needsNewBox(draft, mockupId);
  const wrongBox = outdated ? "The image changed while you were writing. Draw the box again." : box && size && boxProblem(box, size);
  const canSave = note.trim() !== "" && !wrongBox && !isSaving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    const problem = await onSave();
    setSaving(false);
    setFailure(problem);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save();
  };
  const press = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape") onCancel();
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void save();
  };
  return (
    <form className="note-form" ref={form} onSubmit={submit} onKeyDown={press} aria-label={original ? "Edit note" : "New note"}>
      <label>
        Note
        <textarea autoFocus rows={3} value={note} onChange={(e) => onChange({ ...draft, note: e.target.value })} />
      </label>
      <fieldset>
        <legend>What should change?</legend>
        {(Object.keys(KIND) as NoteKind[]).map((k) => (
          <label key={k}>
            <input type="radio" name="kind" checked={k === kind} onChange={() => onChange({ ...draft, kind: k })} />
            <i className={`codicon codicon-${KIND[k].icon}`} aria-hidden />{KIND[k].changes}
          </label>
        ))}
      </fieldset>
      {box && size && (
        <fieldset className="numbers">
          <legend>Box, in image pixels</legend>
          {SIDES.map(([side, label]) => (
            <label key={side}>
              {label}
              <input type="number" min={0} step="any" value={Number.isNaN(box[side]) ? "" : box[side]} onChange={(e) => onChange({ ...draft, box: { ...box, [side]: e.target.valueAsNumber } })} />
            </label>
          ))}
        </fieldset>
      )}
      <Problem text={wrongBox ?? failure} />
      <div className="actions">
        <button type="submit" className="primary" disabled={!canSave} title="Save (Ctrl+Enter)">Save</button>
        <button type="button" className="secondary" onClick={onCancel} title="Cancel (Escape)">Cancel</button>
        {box && size && <button type="button" className="secondary end" onClick={onRedraw}>Draw again</button>}
      </div>
    </form>
  );
}
