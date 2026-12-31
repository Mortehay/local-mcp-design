import { useState } from "react";
import type { ScreenView } from "../messages";
import { NewScreen } from "./NewForms";
import { OpenNotes } from "./OpenNotes";
import { Status } from "./Status";

interface Props {
  name: string;
  screens: ScreenView[];
  /** Undefined while the board is open. */
  chosen: string | undefined;
  onChoose: (id: string) => void;
  onBoard: () => void;
}

export function ScreenList({ name, screens, chosen, onChoose, onBoard }: Props) {
  const [isAdding, setAdding] = useState(false);
  const added = (id: string) => {
    setAdding(false);
    onChoose(id);
  };
  return (
    <nav className="list-pane" aria-label="Screens">
      <h1 className="pane-title" title={name}>{name}</h1>
      <button className="row screen-row" aria-current={chosen === undefined || undefined} onClick={onBoard}><i className="codicon codicon-layout" aria-hidden />All screens</button>
      <ul>
        {screens.map(({ id, title, status, openNotes }) => (
          <li key={id}>
            <button className="row screen-row" aria-current={id === chosen || undefined} onClick={() => onChoose(id)} title={title}>
              <span className="cut">{title}</span>
              <Status status={status} />
              <OpenNotes count={openNotes} />
            </button>
          </li>
        ))}
      </ul>
      {isAdding
        ? <NewScreen taken={screens.map((s) => s.id)} onDone={added} onCancel={() => setAdding(false)} />
        : <button className="row screen-row" onClick={() => setAdding(true)}><i className="codicon codicon-add" aria-hidden />New screen</button>}
    </nav>
  );
}
