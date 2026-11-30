import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

interface FormFieldProps {
  id?: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  className?: string;
  children: ReactNode;
}

export function FormField({
  id,
  label,
  required,
  hint,
  error,
  className = '',
  children,
}: FormFieldProps) {
  return (
    <div className={`space-y-1.5 ${className}`.trim()}>
      <label
        htmlFor={id}
        className="block text-xs font-medium text-stone-700 dark:text-stone-300"
      >
        <span>{label}</span>
        {required && <span className="text-orange-600 dark:text-orange-400 ml-0.5">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] text-red-600 dark:text-red-400 leading-snug">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-snug">{hint}</p>
      ) : null}
    </div>
  );
}

const CONTROL_BASE =
  'w-full rounded-lg border border-stone-300/90 dark:border-[#3d291d] bg-white dark:bg-[#100b08] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 transition-colors focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 dark:focus:border-orange-400 dark:focus:ring-orange-400/20 disabled:opacity-55 disabled:bg-stone-100 dark:disabled:bg-[#16100c]';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  mono?: boolean;
  compact?: boolean;
}

export function Input({ mono = false, compact = false, className = '', ...rest }: InputProps) {
  return (
    <input
      className={`${CONTROL_BASE} ${compact ? 'min-h-[34px] px-2.5 py-1.5 text-xs' : 'min-h-[38px] px-3 py-2 text-xs sm:text-sm'} ${mono ? 'font-mono' : ''} ${className}`.trim()}
      {...rest}
    />
  );
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  compact?: boolean;
}

export function Select({ compact = false, className = '', children, ...rest }: SelectProps) {
  return (
    <select
      className={`${CONTROL_BASE} ${compact ? 'min-h-[34px] px-2.5 py-1.5 text-xs' : 'min-h-[38px] px-3 py-2 text-xs sm:text-sm'} ${className}`.trim()}
      {...rest}
    >
      {children}
    </select>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  mono?: boolean;
}

export function Textarea({ mono = false, className = '', ...rest }: TextareaProps) {
  return (
    <textarea
      className={`${CONTROL_BASE} px-3 py-2 text-xs sm:text-sm leading-relaxed ${mono ? 'font-mono' : ''} ${className}`.trim()}
      {...rest}
    />
  );
}

interface SwitchProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  description?: string;
}

export function Switch({
  id,
  checked,
  onChange,
  disabled = false,
  label,
  description,
}: SwitchProps) {
  return (
    <label
      htmlFor={id}
      className={`inline-flex items-start gap-3 select-none ${disabled ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors duration-150 mt-0.5 ${
          checked
            ? 'bg-orange-600 border-orange-600 dark:bg-orange-500 dark:border-orange-500'
            : 'bg-stone-200 dark:bg-stone-700 border-stone-300 dark:border-stone-600'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform duration-150 ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </button>
      {(label || description) && (
        <span className="space-y-0.5 text-xs">
          {label && <span className="block font-medium text-stone-800 dark:text-stone-200">{label}</span>}
          {description && (
            <span className="block text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
              {description}
            </span>
          )}
        </span>
      )}
    </label>
  );
}
