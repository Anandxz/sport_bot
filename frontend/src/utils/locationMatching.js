export function normalizeLocationLabel(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLocaleLowerCase('en-IN')
    .replace(/[.,;:()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
