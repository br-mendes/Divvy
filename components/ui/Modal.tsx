"use client";

import React, { useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children, size = 'md' }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const sizeClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-2xl',
  };

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-modal="true"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className={`m-auto w-[calc(100%_-_2rem)] ${sizeClasses[size]} max-h-[calc(100dvh_-_2rem)] open:flex flex-col
        rounded-[28px] sm:rounded-3xl border border-gray-100 dark:border-dark-700 p-0 overflow-hidden
        bg-white dark:bg-dark-800 text-gray-900 dark:text-white shadow-2xl
        backdrop:bg-dark-950/80 backdrop:backdrop-blur-sm`}
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-50 p-5 dark:border-dark-700">
        <h3 id={titleId} className="min-w-0 break-words text-lg font-bold">
          {title}
        </h3>
        <button
          type="button"
          aria-label="Fechar"
          onClick={onClose}
          className="shrink-0 rounded-full p-2 text-gray-400 hover:bg-gray-100 dark:hover:bg-dark-700 transition-colors"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      <div className="min-h-0 overflow-auto custom-scrollbar p-5 sm:p-6">
        {children}
      </div>
    </dialog>,
    document.body
  );
};
