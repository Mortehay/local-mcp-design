import type { ScreenView } from "../messages";
import { Status } from "./Status";

interface Props {
  name: string;
  screens: ScreenView[];
  chosen: string;
  onChoose: (id: string) => void;
}

export function ScreenList({ name, screens, chosen, onChoose }: Props) {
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
    </nav>
  );
}
