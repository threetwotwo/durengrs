/**
 * Trees in order everywhere: by block letter, then number as a number (A2 before A10, A10 before B1), case ignored.
 * Lists by day keep the newest day first and the trees in order within each day.
 */
export const compareTreeIds = (a?: string | null, b?: string | null) =>
  String(a || '').localeCompare(String(b || ''), undefined, { numeric: true, sensitivity: 'base' });
