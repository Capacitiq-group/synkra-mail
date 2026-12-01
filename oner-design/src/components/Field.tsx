import React from 'react';
import type { FieldStyleId } from '../tokens/types';
import { useSiteSystem } from '../theme/ThemeProvider';

export interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  styleId?: FieldStyleId;
  hint?: string;
  error?: string;
  textarea?: boolean;
}

export function Field({
  label, styleId, hint, error, textarea, id, className = '', ...rest
}: FieldProps) {
  const { system } = useSiteSystem();
  const fid = id ?? `f-${label.toLowerCase().replace(/\W+/g, '-')}`;
  const sid = styleId ?? system.field;

  return (
    <div className={`fl ${className}`} data-fl={sid} data-invalid={error ? 'true' : undefined}>
      <div className="fl__control">
        {textarea
          ? <textarea id={fid} placeholder=" " {...(rest as unknown as React.TextareaHTMLAttributes<HTMLTextAreaElement>)} />
          : <input id={fid} placeholder=" " {...rest} />}
        <label htmlFor={fid}>{label}</label>
      </div>
      {hint && !error && <p className="fl__hint">{hint}</p>}
      {error && <p className="fl__error" role="alert">{error}</p>}
    </div>
  );
}