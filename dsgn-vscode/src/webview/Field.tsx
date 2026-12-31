import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { Problem } from "./Problem";

interface Props {
  label: string;
  value: string;
  hint?: string;
  isLong?: boolean;
  isCode?: boolean;
  /** Resolves to what went wrong, if anything. */
  onSave: (value: string) => Promise<string | undefined>;
  /** Called instead of showing the problem here, when the field is gone by then. */
  onLateProblem: (problem: string) => void;
}

/** Saves when it is left or Enter is pressed. Text being typed is never replaced by changes from outside. */
export function Field({ label, value, hint, isLong = false, isCode = false, onSave, onLateProblem }: Props) {
  const id = useId();
  const [typed, setTyped] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const isShown = useRef(true);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);

  const save = async () => {
    const text = typed?.trim();
    if (text === undefined || text === value) return cancel();
    const failure = await onSave(text);
    if (failure && !isShown.current) return onLateProblem(`${label}: ${failure}`);
    setProblem(failure);
    if (!failure) setTyped((now) => (now === typed ? undefined : now));
  };
  const cancel = () => {
    setTyped(undefined);
    setProblem(undefined);
  };
  const press = (e: KeyboardEvent) => {
    if (e.key === "Escape") cancel();
    if (e.key === "Enter" && (!isLong || e.ctrlKey || e.metaKey)) void save();
  };
  const shared = {
    id, className: isCode ? "path" : undefined, value: typed ?? value, onBlur: save, onKeyDown: press, "aria-describedby": hint ? `${id}-hint` : undefined, "aria-invalid": problem !== undefined,
    onChange: (e: { target: { value: string } }) => setTyped(e.target.value),
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {isLong ? <textarea rows={Math.min(8, Math.max(2, Math.ceil(shared.value.length / 38)))} {...shared} /> : <input type="text" {...shared} />}
      {hint && <p className="muted hint" id={`${id}-hint`}>{hint}</p>}
      <Problem text={problem} />
    </div>
  );
}
