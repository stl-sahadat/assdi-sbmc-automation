'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface SmartPopoverRect {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function computeSmartPopoverPosition(
  anchorRect: DOMRect,
  preferredWidth: number,
  contentHeight: number,
  align: 'left' | 'right' = 'left',
  minWidth = 220
): SmartPopoverRect {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const margin = 12;
  const topMargin = 68;
  const gap = 8;

  const width = Math.max(
    Math.min(minWidth, vw - margin * 2),
    Math.min(preferredWidth, vw - margin * 2)
  );

  const rawLeft = align === 'right' ? anchorRect.right - width : anchorRect.left;
  const left = Math.max(margin, Math.min(rawLeft, vw - width - margin));

  const spaceBelow = Math.max(0, vh - anchorRect.bottom - margin - gap);
  const spaceAbove = Math.max(0, anchorRect.top - topMargin - gap);
  const openUp = spaceBelow < Math.min(contentHeight, 240) && spaceAbove > spaceBelow;

  const available = openUp ? spaceAbove : spaceBelow;
  const maxHeight = Math.max(110, Math.min(contentHeight, available));
  const renderedH = Math.min(contentHeight, maxHeight);

  const rawTop = openUp
    ? anchorRect.top - renderedH - gap
    : anchorRect.bottom + gap;
  const top = Math.max(topMargin, Math.min(rawTop, vh - renderedH - margin));

  return { top, left, width, maxHeight };
}

interface SmartAnchoredPopoverProps {
  isOpen: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  preferredWidth?: number;
  maxHeight?: number;
  minWidth?: number;
  align?: 'left' | 'right';
  className?: string;
  showBackdrop?: boolean;
  children: React.ReactNode;
}

export function SmartAnchoredPopover({
  isOpen,
  anchorEl,
  onClose,
  preferredWidth = 300,
  maxHeight = 400,
  minWidth = 250,
  align = 'left',
  className = '',
  showBackdrop = true,
  children,
}: SmartAnchoredPopoverProps) {
  const [mounted, setMounted] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<SmartPopoverRect>({
    top: 80,
    left: 16,
    width: 300,
    maxHeight: 380,
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const updatePosition = () => {
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const measuredH = contentRef.current ? Math.min(contentRef.current.scrollHeight || maxHeight, maxHeight) : maxHeight;
    setPos(computeSmartPopoverPosition(rect, preferredWidth, measuredH, align, minWidth));
  };

  useLayoutEffect(() => {
    if (!isOpen || !anchorEl) return;
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, anchorEl, preferredWidth, maxHeight, align, minWidth]);

  if (!mounted || !isOpen) return null;

  return createPortal(
    <>
      {showBackdrop && (
        <div
          className="fixed inset-0 z-[290] bg-black/20"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <div
        ref={contentRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          top: `${pos.top}px`,
          left: `${pos.left}px`,
          width: `${pos.width}px`,
          maxHeight: `${pos.maxHeight}px`,
        }}
        className={`z-[300] overflow-y-auto modal-scroll-clean ${className}`}
      >
        {children}
      </div>
    </>,
    document.body
  );
}
