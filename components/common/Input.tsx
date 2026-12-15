'use client';

import * as React from 'react';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
  helperText?: string;
  icon?: React.ReactNode;
  showPasswordToggle?: boolean;
};

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    id,
    label,
    error,
    helperText,
    icon,
    showPasswordToggle = false,
    type = 'text',
    className = '',
    required,
    disabled,
    ...props
  },
  ref
) {
  const autoId = React.useId();
  const safeAutoId = String(autoId).replace(/[:]/g, '');
  const hasPasswordToggle = showPasswordToggle && type === 'password';
  const resolvedId = id ?? (label || hasPasswordToggle ? `input-${safeAutoId}` : undefined);

  const [showPassword, setShowPassword] = React.useState(false);
  const hasError = Boolean(error);
  const inputType = hasPasswordToggle ? (showPassword ? 'text' : 'password') : type;
  const toggleText = showPassword ? 'Ocultar senha' : 'Mostrar senha';

  const describedBy =
    hasError && resolvedId ? `${resolvedId}-error` : helperText && resolvedId ? `${resolvedId}-help` : undefined;

  return (
    <div className={['w-full', className].filter(Boolean).join(' ')}>
      {label ? (
        <label htmlFor={resolvedId} className="mb-1 block text-sm font-medium text-gray-700">
          {label}
          {required ? <span className="ml-1 text-red-600">*</span> : null}
        </label>
      ) : null}

      <div className="relative">
        {icon ? (
          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-gray-500">
            {icon}
          </span>
        ) : null}

        <input
          {...props}
          ref={ref}
          id={resolvedId}
          type={inputType}
          required={required}
          disabled={disabled}
          aria-invalid={hasError ? true : undefined}
          aria-describedby={describedBy}
          className={[
            'block w-full rounded-md border px-3 py-2 text-sm outline-none transition',
            'focus:ring-2 focus:ring-gray-300',
            icon ? 'pl-10' : '',
            hasPasswordToggle ? 'pr-32' : '',
            hasError ? 'border-red-300 focus:ring-red-200' : 'border-gray-300',
            disabled ? 'bg-gray-100 text-gray-600 cursor-not-allowed' : 'bg-white text-gray-900',
          ]
            .filter(Boolean)
            .join(' ')}
        />

        {hasPasswordToggle && (
          <button type="button" disabled={disabled} aria-controls={resolvedId}
            className="absolute inset-y-0 right-0 flex items-center whitespace-nowrap rounded-r-md px-3 text-xs font-semibold text-gray-700 hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
            onClick={() => setShowPassword(value => !value)}>{toggleText}</button>
        )}
      </div>

      {hasError ? (
        <p id={resolvedId ? `${resolvedId}-error` : undefined} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      ) : helperText ? (
        <p id={resolvedId ? `${resolvedId}-help` : undefined} className="mt-1 text-xs text-gray-500">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});

Input.displayName = 'Input';

export default Input;