import { useEffect, useRef, useState } from 'react';
import { format, isValid, parse } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Calendar as CalendarIcon } from 'lucide-react';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';

interface DatePickerInputProps {
  id?: string;
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
}

function isoToDisplay(iso: string): string {
  if (!iso) return '';
  const parsed = parse(iso, 'yyyy-MM-dd', new Date());
  return isValid(parsed) ? format(parsed, 'dd/MM/yyyy') : '';
}

function isoToDate(iso: string): Date | undefined {
  if (!iso) return undefined;
  const parsed = parse(iso, 'yyyy-MM-dd', new Date());
  return isValid(parsed) ? parsed : undefined;
}

function maskDateDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function detectMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
}

export function DatePickerInput({ id, value, onChange }: DatePickerInputProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(() => isoToDisplay(value));
  const [isMobile, setIsMobile] = useState(detectMobile);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setText(isoToDisplay(value));
  }, [value]);

  useEffect(() => {
    const handleResize = () => setIsMobile(detectMobile());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleManualChange = (raw: string) => {
    if (isMobile) return;
    const masked = maskDateDigits(raw);
    setText(masked);

    if (masked.length === 0) {
      onChange('');
      return;
    }

    if (masked.length === 10) {
      const parsed = parse(masked, 'dd/MM/yyyy', new Date());
      if (isValid(parsed) && format(parsed, 'dd/MM/yyyy') === masked) {
        onChange(format(parsed, 'yyyy-MM-dd'));
      }
    }
  };

  const handleManualBlur = () => {
    if (isMobile) return;
    if (!text) {
      onChange('');
      return;
    }
    const parsed = parse(text, 'dd/MM/yyyy', new Date());
    if (isValid(parsed) && format(parsed, 'dd/MM/yyyy') === text) {
      onChange(format(parsed, 'yyyy-MM-dd'));
    } else {
      // Revert to last valid value
      setText(isoToDisplay(value));
    }
  };

  const selectedDate = isoToDate(value);

  return (
    <div className="date-picker-wrapper" ref={wrapperRef}>
      <div className="date-input-box">
        <input
          id={id}
          type="text"
          readOnly={isMobile}
          inputMode={isMobile ? 'none' : 'numeric'}
          placeholder="DD/MM/AAAA"
          value={text}
          onClick={() => {
            if (isMobile) setOpen(true);
          }}
          onChange={(e) => handleManualChange(e.target.value)}
          onBlur={handleManualBlur}
          onKeyDown={(e) => {
            if (!isMobile && e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen((prev) => !prev);
            }
          }}
        />
        <button
          type="button"
          className="date-trigger-btn"
          onClick={() => setOpen((prev) => !prev)}
          aria-label="Abrir calendário"
        >
          <CalendarIcon size={16} />
        </button>
      </div>

      {open && (
        <div className={`calendar-popover ${isMobile ? 'mobile-modal' : ''}`}>
          <DayPicker
            mode="single"
            locale={ptBR}
            selected={selectedDate}
            defaultMonth={selectedDate ?? new Date()}
            onSelect={(day) => {
              if (day) {
                const iso = format(day, 'yyyy-MM-dd');
                onChange(iso);
                setText(format(day, 'dd/MM/yyyy'));
              }
              setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
