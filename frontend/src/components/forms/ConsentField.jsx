export default function ConsentField({ id, checked, onChange, title, description, disabled = false }) {
  return (
    <label className={`consent-field${checked ? ' consent-field--checked' : ''}`} htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="consent-field__control" aria-hidden="true" />
      <span className="consent-field__copy">
        <strong>{title}</strong>
        <span>{description}</span>
      </span>
    </label>
  );
}
