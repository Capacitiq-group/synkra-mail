import type { FormSpec } from '../contracts/records';
import { Button } from '../components/Button';
import { Field } from '../components/Field';

export type FormsVariant =
  | 'fm.single-column' | 'fm.two-column' | 'fm.card' | 'fm.split-info' | 'fm.wizard'
  | 'fm.inline-compact' | 'fm.glass' | 'fm.sectioned' | 'fm.upload-first' | 'fm.contact-quote'
  | 'fm.minimal-underline' | 'fm.conversational';

export const FORMS_VARIANTS: readonly FormsVariant[] = [
  'fm.single-column', 'fm.two-column', 'fm.card', 'fm.split-info', 'fm.wizard',
  'fm.inline-compact', 'fm.glass', 'fm.sectioned', 'fm.upload-first', 'fm.contact-quote',
  'fm.minimal-underline', 'fm.conversational',
];

export interface FormsContent {
  eyebrow?: string;
  heading: string;
  intro?: string;
  /** Editor copy for fm.split-info. */
  info?: { title: string; body: string }[];
  /** POPIA consent label — mandatory on submissions (R18). */
  consentLabel?: string;
}

export interface FormsProps {
  variant: FormsVariant;
  content: FormsContent;
  /** app:forms — structure and field types are configured in the Forms app (§5.13). */
  spec: FormSpec;
}

/** Renders one Forms-app field using the SiteSystem field token. */
function SpecField({ f }: { f: FormSpec['fields'][number] }) {
  if (f.type === 'textarea') return <Field label={f.label} textarea hint={f.hint} />;
  if (f.type === 'select') {
    return (
      <div className="fl">
        <label className="fl__label" htmlFor={f.id}>{f.label}{f.required && ' *'}</label>
        <select id={f.id} required={f.required} className="fm__select">
          <option value="">Choose…</option>
          {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        {f.hint && <p className="fl__hint">{f.hint}</p>}
      </div>
    );
  }
  if (f.type === 'checkbox') {
    return (
      <label className="fm__checkbox">
        <input type="checkbox" required={f.required} /> {f.label}
      </label>
    );
  }
  if (f.type === 'file') {
    return (
      <div className="fm__upload">
        <span aria-hidden>⬆</span>
        <label htmlFor={f.id}>{f.label}{f.required && ' *'}</label>
        <input id={f.id} type="file" required={f.required} />
        {f.hint && <p className="fl__hint">{f.hint}</p>}
      </div>
    );
  }
  return <Field label={f.label} type={f.type} required={f.required} placeholder={f.placeholder} hint={f.hint} />;
}

export function Forms({ variant, content, spec }: FormsProps) {
  const fields = spec.fields;
  const fieldList = fields.map((f) => <SpecField key={f.id} f={f} />);
  const consent = (
    <label className="ck__consent">
      <input type="checkbox" required />
      {content.consentLabel ?? 'I agree that my details may be processed under POPIA to handle this enquiry.'}
    </label>
  );
  const submit = <Button>{spec.submitLabel ?? 'Send'}</Button>;

  return (
    <section className="sec fm" data-fm={variant}>
      <div className="sec__inner">
        <header className="fm__head">
          {content.eyebrow && <p className="fm__eyebrow">{content.eyebrow}</p>}
          <h2>{content.heading}</h2>
          {content.intro && <p className="fm__intro">{content.intro}</p>}
        </header>

        <form className="fm__form" onSubmit={(e) => e.preventDefault()}>

          {variant === 'fm.card' && <div className="fm__panel">{fieldList}{consent}{submit}</div>}
          {variant === 'fm.glass' && <div className="fm__panel" data-glass>{fieldList}{consent}{submit}</div>}

          {variant === 'fm.two-column' && (
            <div className="fm__panel fm__two-col">{fieldList}{consent}{submit}</div>
          )}

          {variant === 'fm.split-info' && (
            <div className="fm__split">
              <aside className="fm__info">
                {(content.info ?? []).map((i) => (
                  <div key={i.title}><h3>{i.title}</h3><p>{i.body}</p></div>
                ))}
              </aside>
              <div className="fm__panel">{fieldList}{consent}{submit}</div>
            </div>
          )}

          {(variant === 'fm.single-column' || variant === 'fm.minimal-underline' || variant === 'fm.contact-quote') && (
            <div className="fm__panel" data-underline={variant === 'fm.minimal-underline' || undefined}>{fieldList}{consent}{submit}</div>
          )}

          {variant === 'fm.wizard' && (
            <div className="fm__panel" data-wizard>
              <ol className="fm__wiz-steps" aria-hidden>
                {['Details', 'Project', 'Budget'].map((s, i) => <li key={s} data-active={i === 0 || undefined}>{s}</li>)}
              </ol>
              {fieldList.slice(0, Math.ceil(fieldList.length / 2))}
              {consent}
              {submit}
            </div>
          )}

          {variant === 'fm.inline-compact' && (
            <div className="fm__inline">
              {fields.slice(0, 3).map((f) => <SpecField key={f.id} f={f} />)}
              {consent}
              {submit}
            </div>
          )}

          {variant === 'fm.sectioned' && (
            <div className="fm__panel">
              <fieldset className="fm__section">
                <legend>Your details</legend>
                {fieldList.slice(0, 2)}
              </fieldset>
              <fieldset className="fm__section">
                <legend>Enquiry</legend>
                {fieldList.slice(2)}
              </fieldset>
              {consent}{submit}
            </div>
          )}

          {variant === 'fm.upload-first' && (
            <div className="fm__panel">
              {fields.filter((f) => f.type === 'file').map((f) => <SpecField key={f.id} f={f} />)}
              {fields.filter((f) => f.type !== 'file').map((f) => <SpecField key={f.id} f={f} />)}
              {consent}{submit}
            </div>
          )}

          {variant === 'fm.conversational' && (
            <div className="fm__panel fm__convo">
              {fields.slice(0, 3).map((f, i) => (
                <div key={f.id} className="fm__convo-step" data-active={i === 0 || undefined}>
                  <p className="fm__question">{f.label}?</p>
                  <SpecField f={{ ...f, label: '' }} />
                </div>
              ))}
              {consent}{submit}
            </div>
          )}
        </form>
      </div>
    </section>
  );
}
