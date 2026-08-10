import { bangaloreLocations, findLocationPreset } from '../../data/bangaloreLocations.js';
import Field from './Field.jsx';

export default function LocationPicker({
  id = 'location',
  value,
  onChange,
  error,
  disabled = false,
}) {
  const matchedPreset = findLocationPreset(value);
  const hasUnmatchedValue = Boolean(value?.locationLabel && !matchedPreset);
  const selectValue = matchedPreset?.id ?? (hasUnmatchedValue ? '__current' : '');

  return (
    <Field
      id={id}
      label="Location"
      helper="Choose a general Bangalore neighborhood; no precise address is needed."
      error={error}
      required
    >
      <select
        value={selectValue}
        disabled={disabled}
        onChange={(event) => {
          const preset = bangaloreLocations.find((item) => item.id === event.target.value);
          onChange(preset ? {
            locationLabel: preset.label,
            latitude: preset.latitude,
            longitude: preset.longitude,
          } : null);
        }}
      >
        <option value="">Select a neighborhood</option>
        {hasUnmatchedValue && <option value="__current">{value.locationLabel}</option>}
        {bangaloreLocations.map((location) => (
          <option key={location.id} value={location.id}>{location.label}</option>
        ))}
      </select>
    </Field>
  );
}
