import React, { useEffect, useId, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowDown01Icon, Tick02Icon } from '@hugeicons/core-free-icons';

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface CustomSelectProps {
  value: string;
  placeholder: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  value,
  placeholder,
  options,
  onChange,
  ariaLabel,
}) => {
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  const selected = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        const currentIdx = options.findIndex((o) => o.value === value);
        setFocusedIndex(currentIdx >= 0 ? currentIdx : 0);
      }
      return next;
    });
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setFocusedIndex(0);
      } else {
        setFocusedIndex((idx) => (idx + 1) % options.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setFocusedIndex(options.length - 1);
      } else {
        setFocusedIndex((idx) => (idx - 1 + options.length) % options.length);
      }
    } else if (event.key === 'Enter' && open && focusedIndex >= 0) {
      event.preventDefault();
      const target = options[focusedIndex];
      if (target) {
        onChange(target.value);
        setOpen(false);
      }
    }
  };

  return (
    <div ref={rootRef} className={`custom-select ${open ? 'is-open' : ''}`}>
      <button
        type="button"
        className="custom-select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        onClick={handleToggle}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className={`custom-select-value ${selected ? '' : 'is-placeholder'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <span className="custom-select-chevron">
          <HugeiconsIcon icon={ArrowDown01Icon} size={14} strokeWidth={1.8} />
        </span>
      </button>

      <div
        id={listId}
        role="listbox"
        className={`custom-select-menu ${open ? 'open' : ''}`}
        aria-hidden={!open}
      >
        {options.map((opt, idx) => {
          const isSelected = opt.value === value;
          const isFocused = idx === focusedIndex;
          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={isSelected}
              tabIndex={open ? 0 : -1}
              className={`custom-select-option ${isSelected ? 'selected' : ''} ${isFocused ? 'focused' : ''}`}
              onMouseEnter={() => setFocusedIndex(idx)}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
            >
              <span className="custom-select-option-main">
                <span className="custom-select-option-label">{opt.label}</span>
                {opt.hint && <span className="custom-select-option-hint">{opt.hint}</span>}
              </span>
              {isSelected && (
                <HugeiconsIcon icon={Tick02Icon} size={14} strokeWidth={2} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
