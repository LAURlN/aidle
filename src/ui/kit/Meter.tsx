import k from './kit.module.css';

/** A thin progress bar. Always paired with text by the caller (never colour or length alone). */
export function Meter({ value, label }: { value: number; label: string }) {
  const v = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  return <progress class={k['meter']} value={v} max={1} aria-label={label} />;
}
