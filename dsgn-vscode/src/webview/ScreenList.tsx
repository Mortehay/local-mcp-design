import { useState } from "react";
import type { ScreenView } from "../messages";
import { NewScreen } from "./NewForms";
import { Status } from "./Status";

interface Props {
  name: string;
  screens: ScreenView[];
  chosen: string;
  onChoose: (id: string) => void;
}

export function ScreenList({ name, screens, chosen, onChoose }: Props) {
  const [isAdding, setAdding] = useState(false);
  const added = (id: string) => {
    setAdding(false);
    onChoose(id);
  };
  return (
    <nav className="list-pane" aria-label="Screens">
      <h1 className="pane-title" title={name}>{name}</h1>
      <ul>
        {screens.map(({ id, title, status, openNotes }) => (
          <li key={id}>
            <button className="row screen-row" aria-current={id === chosen || undefined} onClick={() => onChoose(id)} title={title}>
              <span className="cut">{title}</span>
              <Status status={status} />
              {openNotes > 0 && <span className="count" aria-label={`${openNotes} open ${openNotes === 1 ? "note" : "notes"}`} title="Open notes">{openNotes}</span>}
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
