import { type FormEvent, type KeyboardEvent, useState } from "react";
import { sendEdit } from "./host";
import { idFrom } from "./notes";
import { Problem } from "./Problem";

export function NewDesign() {
  const [name, setName] = useState("");
  const [width, setWidth] = useState(1280);
  const [height, setHeight] = useState(720);
  const [problem, setProblem] = useState<string>();
  const isValid = name.trim() !== "" && [width, height].every((n) => Number.isInteger(n) && n > 0);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (isValid) setProblem((await sendEdit({ type: "createDesign", name: name.trim(), viewport: { width, height } })).problem);
  };
  return (
    <form className="new-form" onSubmit={submit}>
      <label>Name<input type="text" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Garage UI" /></label>
      <fieldset className="numbers">
        <legend>Screen size, in pixels</legend>
        <label>Width<input type="number" min={1} value={width || ""} onChange={(e) => setWidth(e.target.valueAsNumber)} /></label>
        <label>Height<input type="number" min={1} value={height || ""} onChange={(e) => setHeight(e.target.valueAsNumber)} /></label>
      </fieldset>
      <Problem text={problem} />
      <div className="actions"><button className="primary" disabled={!isValid}>Create design</button></div>
    </form>
  );
}

interface NewScreenProps {
  taken: string[];
  onDone: (id: string) => void;
  onCancel?: () => void;
}

export function NewScreen({ taken, onDone, onCancel }: NewScreenProps) {
  const [title, setTitle] = useState("");
  const [ownId, setOwnId] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const id = ownId ?? (title.trim() ? idFrom(title, taken) : "");
  const wrongId = id && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) ? "Use lower-case letters, digits and single dashes." : taken.includes(id) ? "Another screen has this id." : undefined;
  const isValid = title.trim() !== "" && id !== "" && !wrongId;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    const result = await sendEdit({ type: "addScreen", id, title: title.trim() });
    if (result.problem) setProblem(result.problem);
    else onDone(id);
  };
  const press = (e: KeyboardEvent) => {
    if (e.key === "Escape") onCancel?.();
  };
  return (
    <form className="new-form" onSubmit={submit} onKeyDown={press} aria-label="New screen">
      <label>Title<input type="text" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Main Garage" /></label>
      <label>Id<input type="text" className="path" value={id} onChange={(e) => setOwnId(e.target.value)} /></label>
      <Problem text={wrongId ?? problem} />
      <div className="actions">
        <button className="primary" disabled={!isValid}>Add screen</button>
        {onCancel && <button type="button" className="secondary" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
