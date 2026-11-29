import React, { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon } from '@hugeicons/core-free-icons';

interface CollapsibleProps {
  title: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const Collapsible: React.FC<CollapsibleProps> = ({
  title,
  defaultOpen = true,
  open: controlledOpen,
  onOpenChange,
  rightSlot,
  children,
  className = '',
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const toggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };

  return (
    <div className={`collapsible ${isOpen ? 'is-open' : ''} ${className}`.trim()}>
      <div className="collapsible-header">
        <button
          type="button"
          className="collapsible-trigger"
          aria-expanded={isOpen}
          onClick={toggle}
        >
          <span className="collapsible-chevron">
            <HugeiconsIcon icon={ArrowRight01Icon} size={13} strokeWidth={1.9} />
          </span>
          <span className="collapsible-title">{title}</span>
        </button>
        {rightSlot && <div className="collapsible-right">{rightSlot}</div>}
      </div>

      <div className="collapsible-body" aria-hidden={!isOpen}>
        <div className="collapsible-inner">
          <div className="collapsible-content">{children}</div>
        </div>
      </div>
    </div>
  );
};
