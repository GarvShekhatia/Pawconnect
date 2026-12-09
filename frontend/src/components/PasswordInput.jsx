import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useCallback, useEffect, useRef, useState } from 'react';

const DEFAULT_INPUT_CLASS =
  'w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-forest-green focus:outline-none';

export const PasswordInput = forwardRef(function PasswordInput(
  {
    className = '',
    wrapperClassName = 'mt-1',
    hasError = false,
    disabled = false,
    type: _ignoredType,
    ...restProps
  },
  forwardedRef
) {
  const [visible, setVisible] = useState(false);
  const inputRef = useRef(null);

  const setMergedRef = useCallback(
    (node) => {
      inputRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef]
  );

  // Reset visibility to hidden whenever the parent form submits or component unmounts.
  useEffect(() => {
    const form = inputRef.current?.form;
    const handleSubmit = () => {
      setVisible(false);
    };
    if (form) {
      form.addEventListener('submit', handleSubmit);
    }
    return () => {
      if (form) {
        form.removeEventListener('submit', handleSubmit);
      }
      setVisible(false);
    };
  }, []);

  const baseClasses = className || DEFAULT_INPUT_CLASS;
  const errorClasses = hasError ? 'border-red-400 focus:border-red-500' : '';

  return (
    <div className={`relative ${wrapperClassName}`}>
      <input
        {...restProps}
        ref={setMergedRef}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={`${baseClasses} ${errorClasses} pr-12`.trim()}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        disabled={disabled}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-stone-500 transition hover:text-charcoal focus:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-1 disabled:opacity-50"
      >
        {visible ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
});
