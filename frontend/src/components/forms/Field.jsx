import { cloneElement, isValidElement } from 'react';

export default function Field({ id, label, helper, error, required = false, children }) {
  const helperId = helper ? `${id}-helper` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helperId, errorId].filter(Boolean).join(' ') || undefined;
  const control = isValidElement(children)
    ? cloneElement(children, {
      id,
      'aria-describedby': describedBy,
      'aria-invalid': Boolean(error),
      required: required || children.props.required,
    })
    : children;

  return (
    <div className={`form-field${error ? ' form-field--error' : ''}`}>
      <label className="form-label" htmlFor={id}>
        {label}
        {required && <span className="form-required" aria-hidden="true"> *</span>}
      </label>
      {control}
      {helper && <span className="form-helper" id={helperId}>{helper}</span>}
      {error && <span className="form-error" id={errorId}>{error}</span>}
    </div>
  );
}
