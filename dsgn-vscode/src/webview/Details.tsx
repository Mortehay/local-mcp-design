import type { Annotation } from "@dsgn/core/schema";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Edit, ScreenView } from "../messages";
import { KIND } from "./kinds";
import { type NumberedNote, splitNotes } from "./notes";
import { Status } from "./Status";

interface Props {
  screen: ScreenView;
  selectedNote: string | undefined;
  onSelectNote: (id: string | undefined) => void;
  /** A note is being written, so another can't be opened for editing. */
  isWriting: boolean;
  onEditNote: (note: Annotation) => void;
  /** Resolves to what went wrong, if anything. */
  onChangeNote: (edit: Edit) => Promise<string | undefined>;
}

const WHO = { human: "you", llm: "Claude" } as const;

export function Details({ screen, selectedNote, onSelectNote, isWriting, onEditNote, onChangeNote }: Props) {
  const pane = useRef<HTMLElement>(null);
  useEffect(() => {
    if (selectedNote) pane.current?.querySelector(`[data-note="${selectedNote}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selectedNote]);

  const { current, earlier } = splitNotes(screen);
  const original = (id: string) => screen.annotations.find((a) => a.id === id)!;
  const list = (notes: NumberedNote[]) => (
    <ul>
      {notes.map(({ id, number, kind, note, author, resolved }) => (
        <li key={id}>
          <button className={`row note-row ${kind} ${resolved ? "resolved" : ""}`} data-note={id} aria-pressed={id === selectedNote} onClick={() => onSelectNote(id === selectedNote ? undefined : id)}>
            <span className="tag"><i className={`codicon codicon-${KIND[kind].icon}`} aria-hidden />{number}</span>
            <span>
              <span className="text">{note}</span>
              <span className="muted">{KIND[kind].label} by {WHO[author]}{resolved && ", resolved"}</span>
            </span>
          </button>
          {id === selectedNote && <NoteActions key={id} screenId={screen.id} note={original(id)} canEdit={!isWriting} onEdit={onEditNote} onChange={onChangeNote} />}
        </li>
      ))}
    </ul>
  );
  return (
    <aside className="details-pane" ref={pane} aria-label="Details">
      <header>
        <h2>{screen.title}</h2>
        <p><Status status={screen.status} />{screen.approvedBy && <span className="muted"> by {WHO[screen.approvedBy]}</span>}</p>
      </header>
      <section>
        <h3>Notes</h3>
        {current.length ? list(current) : <p className="muted">{screen.image ? "No notes on this image." : "No notes yet."}</p>}
        {earlier.length > 0 && <><h4>From before this image</h4>{list(earlier)}</>}
      </section>
      <section>
        <h3>Screen</h3>
        <dl>
          <Fact name="Id" isCode>{screen.id}</Fact>
          <Fact name="Mockup" isCode>{screen.mockupPath}</Fact>
          <Fact name="Made with">{screen.generator}</Fact>
          <Fact name="Prompt">{screen.prompt}</Fact>
          <Fact name="Component" isCode>{screen.codeTarget?.component}</Fact>
          <Fact name="Layout notes">{screen.codeTarget?.layoutNotes}</Fact>
        </dl>
      </section>
    </aside>
  );
}

interface ActionProps {
  screenId: string;
  note: Annotation;
  canEdit: boolean;
  onEdit: (note: Annotation) => void;
  onChange: (edit: Edit) => Promise<string | undefined>;
}

function NoteActions({ screenId, note, canEdit, onEdit, onChange }: ActionProps) {
  const [isDeleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string>();
  const change = async (edit: Edit) => setProblem(await onChange(edit));
  const { id: noteId, resolved } = note;
  return (
    <div className="note-actions">
      {isDeleting ? (
        <div className="actions" role="group" aria-label="Delete this note?">
          <span>Delete this note?</span>
          <button className="secondary" onClick={() => change({ type: "deleteNote", screenId, noteId })}>Delete</button>
          <button className="secondary" autoFocus onClick={() => setDeleting(false)}>Keep</button>
        </div>
      ) : (
        <div className="actions">
          <button className="secondary" onClick={() => change({ type: "resolveNote", screenId, noteId, resolved: !resolved })}>{resolved ? "Reopen" : "Resolve"}</button>
          <button className="secondary" disabled={!canEdit} onClick={() => onEdit(note)}>Edit</button>
          <button className="secondary" disabled={!canEdit} onClick={() => setDeleting(true)}>Delete…</button>
        </div>
      )}
      {problem && <p role="alert" className="wrong"><i className="codicon codicon-warning" aria-hidden />{problem}</p>}
    </div>
  );
}

function Fact({ name, isCode = false, children }: { name: string; isCode?: boolean; children: ReactNode }) {
  if (!children) return null;
  return <><dt>{name}</dt><dd className={isCode ? "path" : undefined}>{children}</dd></>;
}
