import type { CSSProperties } from 'react';

interface ToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  size?: 'sm' | 'lg';
  accent?: string;
  id?: string;
  disabled?: boolean;
}

export function Toggle({ checked, onChange, label, size = 'sm', accent, id, disabled }: ToggleProps) {
  const style = accent ? ({ '--toggle-accent': accent } as CSSProperties) : undefined;
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`toggle toggle--${size} ${checked ? 'is-on' : 'is-off'}`}
      style={style}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle__thumb" />
    </button>
  );
}
