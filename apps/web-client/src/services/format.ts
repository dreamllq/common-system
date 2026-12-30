const pad = (value: number): string => String(value).padStart(2, '0');

/** Dates read `2026-12-20 14:05`, times without a date read `14:05:09`; anything unparsable comes back untouched. */
export const formatDateTime = (value: unknown): string => {
  if (typeof value !== 'string' || value.length === 0) {
    return '-';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export const formatBytes = (value: unknown): string => {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '-';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${unit === 0 ? size : size.toFixed(1)} ${units[unit]}`;
};

/** Long identifiers stay readable in tables: head and tail are kept, the middle is elided. */
export const shorten = (value: unknown, head = 10, tail = 6): string => {
  const text = typeof value === 'string' ? value : '';
  return text.length > head + tail + 1 ? `${text.slice(0, head)}…${text.slice(-tail)}` : text || '-';
};
