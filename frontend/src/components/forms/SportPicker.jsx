export default function SportPicker({
  sports,
  selected,
  onChange,
  error,
  multiple = true,
  disabled = false,
}) {
  const selectedValues = multiple ? selected : [selected].filter(Boolean);

  function toggleSport(slug) {
    if (multiple) {
      onChange(selectedValues.includes(slug)
        ? selectedValues.filter((value) => value !== slug)
        : [...selectedValues, slug]);
    } else {
      onChange(slug);
    }
  }

  return (
    <fieldset
      className={`choice-fieldset${error ? ' choice-fieldset--error' : ''}`}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? 'sport-picker-error' : undefined}
    >
      <legend>{multiple ? 'Sports you play' : 'Sport'} <span aria-hidden="true">*</span></legend>
      <div className="sport-picker">
        {sports.map((sport) => {
          const checked = selectedValues.includes(sport.slug);
          return (
            <label className={`choice-chip${checked ? ' choice-chip--selected' : ''}`} key={sport.slug}>
              <input
                type={multiple ? 'checkbox' : 'radio'}
                name={multiple ? `sport-${sport.slug}` : 'game-sport'}
                value={sport.slug}
                checked={checked}
                disabled={disabled}
                onChange={() => toggleSport(sport.slug)}
              />
              <span>{sport.name}</span>
            </label>
          );
        })}
      </div>
      {error && <span className="form-error" id="sport-picker-error">{error}</span>}
    </fieldset>
  );
}
