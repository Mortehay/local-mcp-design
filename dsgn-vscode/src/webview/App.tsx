import type { Annotation } from "@dsgn/core/schema";
import { type CSSProperties, useEffect, useState } from "react";
import type { Edit, ToWebview, View } from "../messages";
import { Details } from "./Details";
import { type Draft, draftOf, editOf } from "./drafts";
import type { Size } from "./geometry";
import { recall, remember, send, sendEdit } from "./host";
import { MockupPane } from "./MockupPane";
import { chooseScreen } from "./notes";
import { ScreenList } from "./ScreenList";
import { Splitter } from "./Splitter";

export function App() {
  const [view, setView] = useState<View>();
  const [memory, setMemory] = useState(recall);
  const [selectedNote, selectNote] = useState<string>();

  useEffect(() => {
    const listen = ({ data }: MessageEvent<ToWebview>) => {
      if (data.type === "view") setView(data.view);
    };
    window.addEventListener("message", listen);
    send({ type: "ready" });
    return () => window.removeEventListener("message", listen);
  }, []);
  useEffect(() => remember(memory), [memory]);

  if (!view) return null;
  if (view.kind === "empty") return <Message title="This design is empty" text="Ask Claude to create a design in this file, or write it as text." />;
  if (view.kind === "invalid") return <Message title="This design can't be shown" text={view.problem} isProblem />;

  const screen = chooseScreen(view.screens, memory.screen);
  const orphan = Object.entries(memory.drafts).find(([id]) => !view.screens.some((s) => s.id === id));
  const change = (part: Partial<typeof memory>) => setMemory((m) => ({ ...m, ...part }));
  const setDraft = (id: string, draft: Draft | undefined) =>
    setMemory(({ drafts: { [id]: _, ...others }, ...m }) => ({ ...m, drafts: draft ? { ...others, [id]: draft } : others }));
  if (orphan) return <LostDraft screen={orphan[0]} note={orphan[1].note} onDiscard={() => setDraft(orphan[0], undefined)} />;
  if (!screen) return <Message title={view.name} text="This design has no screens yet. Ask Claude to add one." />;

  const draft = memory.drafts[screen.id];
  const saveDraft = async (size: Size) => {
    const edit = editOf(screen.id, draft!, size);
    const { noteId, problem } = edit ? await sendEdit(edit) : { noteId: draft!.original?.id };
    if (!problem) {
      setDraft(screen.id, undefined);
      selectNote(noteId);
    }
    return problem;
  };
  const changeNote = async (edit: Edit) => (await sendEdit(edit)).problem;
  const startEditing = (note: Annotation) => setDraft(screen.id, draftOf(note, screen.mockupId));
  const choose = (id: string) => {
    change({ screen: id, zoom: "fit" });
    selectNote(undefined);
  };
  const widths = { "--list-width": `${memory.listWidth}px`, "--details-width": `${memory.detailsWidth}px` } as CSSProperties;
  return (
    <div className="panes" style={widths}>
      <ScreenList name={view.name} screens={view.screens} chosen={screen.id} onChoose={choose} />
      <Splitter label="Width of the screen list" value={memory.listWidth} min={140} max={400} grows="right" onChange={(listWidth) => change({ listWidth })} />
      <MockupPane
        key={`${screen.id} ${screen.mockupId ?? ""}`}
        screen={screen}
        viewport={view.viewport}
        zoom={memory.zoom}
        onZoom={(zoom) => change({ zoom })}
        selectedNote={selectedNote}
        onSelectNote={selectNote}
        draft={draft}
        onDraft={(next) => setDraft(screen.id, next)}
        onSave={saveDraft}
      />
      <Splitter label="Width of the details" value={memory.detailsWidth} min={220} max={600} grows="left" onChange={(detailsWidth) => change({ detailsWidth })} />
      <Details key={screen.id} screen={screen} selectedNote={selectedNote} onSelectNote={selectNote} isWriting={draft !== undefined} onEditNote={startEditing} onChangeNote={changeNote} />
    </div>
  );
}

/** The screen of an unsaved note was deleted. The text is shown until the owner lets it go. */
function LostDraft({ screen, note, onDiscard }: { screen: string; note: string; onDiscard: () => void }) {
  return (
    <main className="message" role="alert">
      <h1><i className="codicon codicon-warning" aria-hidden />The screen {screen} was removed while you were writing a note</h1>
      <p>Copy the text if you still need it:</p>
      <textarea readOnly rows={5} value={note} aria-label="Your note" onFocus={(e) => e.target.select()} />
      <button className="primary" onClick={onDiscard}>Discard the note</button>
    </main>
  );
}

function Message({ title, text, isProblem = false }: { title: string; text: string; isProblem?: boolean }) {
  return (
    <main className="message" role={isProblem ? "alert" : undefined}>
      <h1>{isProblem && <i className="codicon codicon-error" aria-hidden />}{title}</h1>
      <p>{text}</p>
      <button className="primary" onClick={() => send({ type: "openAsText" })}>Open as text</button>
    </main>
  );
}
