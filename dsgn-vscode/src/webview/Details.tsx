import type { ScreenPatch } from "@dsgn/core/changes";
import type { FoundFrame } from "@dsgn/core/files";
import type { Annotation, Status as ScreenStatus } from "@dsgn/core/schema";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Approval, Edit, ScreenView } from "../messages";
import { Field } from "./Field";
import { ask } from "./host";
import { KIND } from "./kinds";
import type { Shown } from "./MockupPane";
import { type NumberedNote, splitNotes } from "./notes";
import { Problem } from "./Problem";
import { Status } from "./Status";

type MakeEdit = (edit: Edit) => Promise<string | undefined>;

interface Props {
  screen: ScreenView;
  shown: Shown;
  approval: Approval;
  selectedNote: string | undefined;
  onSelectNote: (id: string | undefined) => void;
  /** A note is being written, so another can't be opened for editing. */
  isWriting: boolean;
  onEditNote: (note: Annotation) => void;
  /** Resolves to what went wrong, if anything. */
  onEdit: MakeEdit;
  /** A problem with a field that is no longer on screen. */
  onLateProblem: (problem: string) => void;
}

const EARLIER_SHOWN: Approval = { allowed: false, reason: "Show the current image to approve this screen." };
const WHO = { human: "you", llm: "Claude" } as const;

export function Details({ screen, shown, approval, selectedNote, onSelectNote, isWriting, onEditNote, onEdit, onLateProblem }: Props) {
  const pane = useRef<HTMLElement>(null);
  useEffect(() => {
    if (selectedNote) pane.current?.querySelector(`[data-note="${selectedNote}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selectedNote]);

  const { here, elsewhere } = splitNotes(screen.annotations, shown.id);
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
          {id === selectedNote && <NoteActions key={id} screenId={screen.id} note={original(id)} canEdit={!isWriting} onEdit={onEditNote} onChange={onEdit} />}
        </li>
      ))}
    </ul>
  );

  const update = (patch: ScreenPatch) => onEdit({ type: "updateScreen", screenId: screen.id, patch });
  const field = { onLateProblem };
  const earlier = shown.isEarlier ? screen.previousMockups.find((m) => m.id === shown.id) : undefined;
  const penFrame = screen.penFrames[shown.id ?? ""];
  return (
    <aside className="details-pane" ref={pane} aria-label="Details">
      <header>
        <h2>{screen.title}</h2>
        <StatusActions screen={screen} approval={shown.isEarlier && approval.allowed ? EARLIER_SHOWN : approval} onEdit={onEdit} />
        <CopyInstruction screenId={screen.id} />
      </header>
      <section>
        <h3>Notes</h3>
        {here.length ? list(here) : <p className="muted">{shown.image ? "No notes on this image." : "No notes yet."}</p>}
        {elsewhere.length > 0 && <><h4>{shown.isEarlier ? "On other images" : "From before this image"}</h4>{list(elsewhere)}</>}
      </section>
      <section>
        <h3>{earlier ? "Earlier image" : "Image"}</h3>
        {earlier ? (
          <dl>
            <Fact name="File" isCode>{earlier.mockupPath}</Fact>
            <Fact name="Made with">{earlier.generator}</Fact>
            <DrawnIn frame={penFrame} />
            <Fact name="Prompt">{earlier.prompt}</Fact>
          </dl>
        ) : (
          <>
            <Field
              {...field} label="File" isCode value={screen.mockupPath ?? ""}
              hint={screen.mockupPath ? "With another file, this image moves to the earlier ones and the screen becomes a draft." : "Relative to the .dsgn file."}
              onSave={async (mockupPath) => (mockupPath ? update({ mockupPath }) : "An image can be replaced but not removed.")}
            />
            <ChooseImage screenId={screen.id} />
            {penFrame && <dl><DrawnIn frame={penFrame} /></dl>}
            <Field {...field} label="Made with" value={screen.generator ?? ""} onSave={(generator) => update({ generator: generator || null })} />
            <Field {...field} label="Prompt" isLong value={screen.prompt ?? ""} onSave={(prompt) => update({ prompt: prompt || null })} />
          </>
        )}
      </section>
      <section>
        <h3>Screen</h3>
        <Field {...field} label="Title" value={screen.title} onSave={async (title) => (title ? update({ title }) : "A screen needs a title.")} />
        <Field {...field} label="Component" isCode value={screen.codeTarget?.component ?? ""} onSave={(component) => update({ codeTarget: { component: component || null } })} />
        <Field {...field} label="Layout notes" isLong value={screen.codeTarget?.layoutNotes ?? ""} onSave={(layoutNotes) => update({ codeTarget: { layoutNotes: layoutNotes || null } })} />
        <dl><Fact name="Id" isCode>{screen.id}</Fact></dl>
      </section>
    </aside>
  );
}

function DrawnIn({ frame: found }: { frame: FoundFrame | undefined }) {
  if (!found) return null;
  const { path, frame, name, problem } = found;
  return (
    <>
      <Fact name="Pencil file" isCode>{path}</Fact>
      <Fact name="Pencil frame">{name ? `${name} (${frame})` : frame}</Fact>
      {problem && <dd><Problem text={problem} /></dd>}
    </>
  );
}

function StatusActions({ screen: { id: screenId, mockupId, status, approvedBy, annotations }, approval, onEdit }: { screen: ScreenView; approval: Approval; onEdit: MakeEdit }) {
  const [problem, setProblem] = useState<string>();
  const set = (next: ScreenStatus) => async () => setProblem(await onEdit({ type: "setStatus", screenId, status: next, seenMockup: mockupId }));
  const openMockupNotes = annotations.filter((a) => a.kind === "mockup" && !a.resolved).length;
  const canBeApproved = status !== "approved";
  return (
    <>
      <p><Status status={status} />{approvedBy && <span className="muted">{status === "approved" ? "by" : ", approved by"} {WHO[approvedBy]}</span>}</p>
      <div className="actions">
        {status === "draft" && <button className="primary" disabled={!approval.allowed} onClick={set("approved")}>Approve</button>}
        {status === "approved" && <button className="secondary" onClick={set("implemented")}>Mark as implemented</button>}
        {status === "implemented" && <button className="secondary" disabled={!approval.allowed} onClick={set("approved")}>Back to approved</button>}
        {status !== "draft" && <button className="secondary" onClick={set("draft")}>Back to draft</button>}
      </div>
      {canBeApproved && !approval.allowed && <p className="muted reason">{approval.reason}</p>}
      {status === "draft" && approval.allowed && openMockupNotes > 0 && <p className="muted">{openMockupNotes} mockup {openMockupNotes === 1 ? "note is" : "notes are"} still open.</p>}
      <Problem text={problem} />
    </>
  );
}

function CopyInstruction({ screenId }: { screenId: string }) {
  const [result, setResult] = useState<{ problem?: string }>();
  useEffect(() => {
    if (!result || result.problem) return;
    const timer = setTimeout(() => setResult(undefined), 2000);
    return () => clearTimeout(timer);
  }, [result]);
  const isCopied = result !== undefined && !result.problem;
  return (
    <>
      <div className="actions" role="status">
        <button className="secondary" onClick={async () => setResult(await ask({ type: "copyInstruction", screenId }))}>
          <i className={`codicon codicon-${isCopied ? "check" : "copy"}`} aria-hidden />{isCopied ? "Copied" : "Copy Claude Instruction"}
        </button>
      </div>
      <Problem text={result?.problem} />
    </>
  );
}

function ChooseImage({ screenId }: { screenId: string }) {
  const [problem, setProblem] = useState<string>();
  return (
    <div className="field">
      <div className="actions"><button className="secondary" onClick={async () => setProblem((await ask({ type: "chooseMockup", screenId })).problem)}>Choose a file…</button></div>
      <Problem text={problem} />
    </div>
  );
}

interface ActionProps {
  screenId: string;
  note: Annotation;
  canEdit: boolean;
  onEdit: (note: Annotation) => void;
  onChange: MakeEdit;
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
      <Problem text={problem} />
    </div>
  );
}

function Fact({ name, isCode = false, children }: { name: string; isCode?: boolean; children: ReactNode }) {
  if (!children) return null;
  return <><dt>{name}</dt><dd className={isCode ? "path" : undefined}>{children}</dd></>;
}
