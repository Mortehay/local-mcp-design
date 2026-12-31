export function Problem({ text }: { text: string | undefined }) {
  return text ? <p role="alert" className="wrong"><i className="codicon codicon-warning" aria-hidden /><span>{text}</span></p> : null;
}
