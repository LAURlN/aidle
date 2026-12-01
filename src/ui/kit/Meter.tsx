import k from './kit.module.css';

/** A thin progress bar. Always paired with text by the caller (never colour or length alone). */
export function Meter({ value, label }: { value: number; label: string }) {
  const v = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  return (
    <div class={k['meter']} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}>
      <i style={{ transform: `scaleX(${v})` }} />
    </div>
  );
}
