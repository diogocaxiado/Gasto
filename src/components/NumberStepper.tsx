import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

interface NumberStepperProps {
  value: number;
  min?: number;
  max?: number;
  ariaLabel: string;
  onChange: (next: number) => void;
}

export function NumberStepper({
  value,
  min = 1,
  max = 60,
  ariaLabel,
  onChange
}: NumberStepperProps) {
  const [text, setText] = useState(String(value));
  const clamp = (n: number) => Math.max(min, Math.min(max, n));

  useEffect(() => {
    setText(String(value));
  }, [value]);

  return (
    <div className="num-stepper">
      <button
        type="button"
        className="num-stepper-btn"
        onClick={() => onChange(clamp(value - 1))}
        disabled={value <= min}
        aria-label={`Diminuir ${ariaLabel}`}
      >
        <Minus size={12} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        value={text}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '');
          setText(digits);
          if (!digits) return;
          const parsed = Number.parseInt(digits, 10);
          if (Number.isFinite(parsed)) {
            onChange(clamp(parsed));
          }
        }}
        onBlur={() => {
          if (!text) {
            onChange(min);
            setText(String(min));
            return;
          }
          const parsed = Number.parseInt(text, 10);
          const next = Number.isFinite(parsed) ? clamp(parsed) : min;
          onChange(next);
          setText(String(next));
        }}
        aria-label={ariaLabel}
      />
      <button
        type="button"
        className="num-stepper-btn"
        onClick={() => onChange(clamp(value + 1))}
        disabled={value >= max}
        aria-label={`Aumentar ${ariaLabel}`}
      >
        <Plus size={12} />
      </button>
    </div>
  );
}
