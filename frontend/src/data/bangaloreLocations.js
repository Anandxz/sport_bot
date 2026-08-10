import { normalizeLocationLabel } from '../utils/locationMatching.js';

export const bangaloreLocations = [
  {
    id: 'koramangala',
    label: 'Koramangala',
    latitude: 12.9352,
    longitude: 77.6245,
  },
  {
    id: 'hsr-layout',
    label: 'HSR Layout',
    latitude: 12.9116,
    longitude: 77.6389,
  },
  {
    id: 'indiranagar',
    label: 'Indiranagar',
    latitude: 12.9784,
    longitude: 77.6408,
  },
  {
    id: 'jayanagar',
    label: 'Jayanagar',
    latitude: 12.925,
    longitude: 77.5938,
  },
  {
    id: 'whitefield',
    label: 'Whitefield',
    latitude: 12.9698,
    longitude: 77.75,
  },
  {
    id: 'yelahanka',
    label: 'Yelahanka',
    latitude: 13.1007,
    longitude: 77.5963,
  },
];

export function findLocationPreset(location) {
  if (!location) return null;
  const labelCandidates = [
    location.locationLabel,
    location.locationLabel?.split(',')[0],
  ].map(normalizeLocationLabel).filter(Boolean);
  return bangaloreLocations.find((preset) => (
    labelCandidates.includes(normalizeLocationLabel(preset.label))
    || (
      Math.abs(preset.latitude - Number(location.latitude)) < 0.0001
      && Math.abs(preset.longitude - Number(location.longitude)) < 0.0001
    )
  )) ?? null;
}
