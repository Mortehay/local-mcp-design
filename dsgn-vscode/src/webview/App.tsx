import type { Annotation } from "@dsgn/core/schema";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import type { Edit, ScreenView, ToWebview, View } from "../messages";
import { BoardPane } from "./BoardPane";
import { Details } from "./Details";
import { type Draft, draftOf, editOf } from "./drafts";
import type { Size } from "./geometry";
import { recall, remember, send, sendEdit } from "./host";
import { MockupPane, type Shown } from "./MockupPane";
import { NewDesign, NewScreen } from "./NewForms";
import { chooseScreen } from "./notes";
import { Problem } from "./Problem";
import { ScreenList } from "./ScreenList";
import { Splitter } from "./Splitter";

export function App() {
  const [view, setView] = useState<View>();
  const [memory, setMemory] = useState(recall);
  const [selectedNote, selectNote] = useState<string>();
  const [earlier, showEarlier] = useState<string>();
  const [lateProblem, setLateProblem] = useState<string>();

  useEffect(() => {
    const listen = ({ data }: MessageEvent<ToWebview>) => {
      if (data.type === "view") setView(data.view);
    };
    window.addEventListener("message", listen);
    send({ type: "ready" });
    return () => window.removeEventListener("message", listen);
  }, []);
  useEffect(() => remember(memory), [memory]);
  const mustFocusImage = useRef(false);
  useEffect(() => {
    if (!mustFocusImage.current) return;
    mustFocusImage.current = false;
    document.querySelector<HTMLElement>(".scroll")?.focus();
  });

  if (!view) return null;
  if (view.kind === "empty") {
    return (
      <main className="message">
        <h1>New design</h1>
        <NewDesign />
      </main>
    );
  }
  if (view.kind === "invalid") return <Unreadable problem={view.problem} />;

  const screen = chooseScreen(view.screens, memory.screen);
  const orphan = Object.entries(memory.drafts).find(([id]) => !view.screens.some((s) => s.id === id));
  const change = (part: Partial<typeof memory>) => setMemory((m) => ({ ...m, ...part }));
  const setDraft = (id: string, draft: Draft | undefined) =>
    setMemory(({ drafts: { [id]: _, ...others }, ...m }) => ({ ...m, drafts: draft ? { ...others, [id]: draft } : others }));
  if (orphan) return <LostDraft screen={orphan[0]} note={orphan[1].note} onDiscard={() => setDraft(orphan[0], undefined)} />;
  if (!screen) {
    return (
      <main className="message">
        <h1>{view.name}</h1>
        <p>This design has no screens yet. Add the first one here, or ask Claude.</p>
        <NewScreen taken={[]} onDone={(id) => change({ screen: id, isBoardOpen: false })} />
      </main>
    );
  }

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
  const makeEdit = async (edit: Edit) => (await sendEdit(edit)).problem;
  const startEditing = (note: Annotation) => setDraft(screen.id, draftOf(note, screen.mockupId));
  const choose = (id: string) => {
    change({ screen: id, zoom: "fit", isBoardOpen: false });
    selectNote(undefined);
    showEarlier(undefined);
  };
  /** The pressed button is gone afterwards, so the keyboard goes to the image. */
  const openFromBoard = (id: string) => {
    mustFocusImage.current = true;
    choose(id);
  };
  const changeBoard = (part: Partial<typeof memory.board>) => setMemory((m) => ({ ...m, board: { ...m.board, ...part } }));
  const shown = shownMockup(screen, earlier);
  /** Notes of an earlier image bring that image along. */
  const pickNote = (id: string | undefined) => {
    selectNote(id);
    const note = screen.annotations.find((a) => a.id === id);
    if (note?.mockupId) showEarlier(note.mockupId === screen.mockupId ? undefined : note.mockupId);
  };
  const widths = { "--list-width": `${memory.listWidth}px`, "--details-width": `${memory.detailsWidth}px` } as CSSProperties;
  return (
    <div className={`panes ${memory.isBoardOpen ? "with-board" : ""}`} style={widths}>
      <ScreenList name={view.name} screens={view.screens} chosen={memory.isBoardOpen ? undefined : screen.id} onChoose={choose} onBoard={() => change({ isBoardOpen: true })} />
      <Splitter label="Width of the screen list" value={memory.listWidth} min={140} max={400} grows="right" onChange={(listWidth) => change({ listWidth })} />
      {memory.isBoardOpen ? (
        <BoardPane
          screens={view.screens}
          viewport={view.viewport}
          chosen={screen.id}
          zoom={memory.board.zoom}
          onZoom={(zoom) => changeBoard({ zoom })}
          start={memory.board.scroll}
          onMove={(scroll) => changeBoard({ scroll })}
          onOpen={openFromBoard}
        />
      ) : (
        <>
          <MockupPane
            key={`${screen.id} ${shown.id ?? ""}`}
            screen={screen}
            shown={shown}
            onShow={(id) => {
              showEarlier(id);
              selectNote(undefined);
            }}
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
          <Details
            key={screen.id}
            screen={screen}
            shown={shown}
            approval={view.approval}
            selectedNote={selectedNote}
            onSelectNote={pickNote}
            isWriting={draft !== undefined}
            onEditNote={startEditing}
            onEdit={makeEdit}
            onLateProblem={setLateProblem}
          />
        </>
      )}
      {lateProblem && <div className="late"><Problem text={lateProblem} /><button className="secondary" onClick={() => setLateProblem(undefined)}>Close</button></div>}
    </div>
  );
}

function shownMockup(screen: ScreenView, earlier: string | undefined): Shown {
  const image = earlier === undefined ? undefined : screen.earlierImages[earlier];
  return image ? { id: earlier, image, isEarlier: true } : { id: screen.mockupId, image: screen.image, isEarlier: false };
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

function Unreadable({ problem }: { problem: string }) {
  return (
    <main className="message" role="alert">
      <h1><i className="codicon codicon-error" aria-hidden />This design can't be shown</h1>
      <p>{problem}</p>
      <button className="primary" onClick={() => send({ type: "openAsText" })}>Open as text</button>
    </main>
  );
}
