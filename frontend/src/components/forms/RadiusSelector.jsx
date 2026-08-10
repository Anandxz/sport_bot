const radiusOptions = [
  { value: 3, label: '3 km', detail: 'Close by' },
  { value: 5, label: '5 km', detail: 'Nearby' },
  { value: 10, label: '10 km', detail: 'Wider area' },
];

export default function RadiusSelector({
  name,
  value,
  onChange,
  error,
  label = 'Notify me within',
  disabled = false,
}) {
  return (
    <fieldset
      className={`choice-fieldset${error ? ' choice-fieldset--error' : ''}`}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? `${name}-error` : undefined}
    >
      <legend>{label} <span aria-hidden="true">*</span></legend>
      <div className="radius-selector">
        {radiusOptions.map((option) => (
          <label
            className={`radius-option${value === option.value ? ' radius-option--selected' : ''}`}
            key={option.value}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              disabled={disabled}
              onChange={() => onChange(option.value)}
            />
            <span>
              <strong>{option.label}</strong>
              <small>{option.detail}</small>
            </span>
          </label>
        ))}
      </div>
      {error && <span className="form-error" id={`${name}-error`}>{error}</span>}
    </fieldset>
  );
}
