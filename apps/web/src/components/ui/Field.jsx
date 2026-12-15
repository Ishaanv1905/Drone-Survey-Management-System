import { useId } from "react";

const CONTROL =
  "w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-base text-ink placeholder:text-slate-500 aria-invalid:border-red-700 sm:text-sm";

// A label, its control and either a hint or an error, linked for screen readers.
function Field({ label, hint, error, required, children }) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
        {!required && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {children({
        id,
        required,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": note ? noteId : undefined,
      })}
      {note && (
        <p id={noteId} className={`mt-1 text-xs ${error ? "text-red-700" : "text-muted"}`}>
          {note}
        </p>
      )}
    </div>
  );
}

export function TextField({ label, hint, error, required = true, ...props }) {
  return (
    <Field {...{ label, hint, error, required }}>
      {(field) => <input className={CONTROL} {...field} {...props} />}
    </Field>
  );
}

export function SelectField({ label, hint, error, required = true, children, ...props }) {
  return (
    <Field {...{ label, hint, error, required }}>
      {(field) => (
        <select className={CONTROL} {...field} {...props}>
          {children}
        </select>
      )}
    </Field>
  );
}
