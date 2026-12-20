export interface SensitiveField {
  field: string;
  permission: string;
  label: string;
  mask: (value: string) => string;
}

export const maskPhone = (value: string): string => {
  const digits = value.replace(/\D/g, '');
  if (digits.length >= 7) {
    return `${value.slice(0, 3)}****${value.slice(-4)}`;
  }
  return digits.length > 0 ? '****' : value;
};

export const SENSITIVE_FIELDS: SensitiveField[] = [
  {
    field: 'mobile',
    permission: 'sensitive_mobile',
    label: '手机号',
    mask: maskPhone,
  },
];

export const FIELD_PERMISSIONS: string[] = SENSITIVE_FIELDS.map(
  (entry) => entry.permission,
);

export interface MaskResult {
  masked: Record<string, string>[];
}

const MAX_DEPTH = 16;

export const maskSensitiveFields = (
  payload: unknown,
  allowed: (permission: string) => boolean,
  selfId?: string,
): MaskResult => {
  const masked: Record<string, string>[] = [];
  const seen = new Set<object>();
  const walk = (value: unknown, depth: number): void => {
    if (
      !value ||
      typeof value !== 'object' ||
      depth > MAX_DEPTH ||
      seen.has(value)
    ) {
      return;
    }
    seen.add(value);
    if (Array.isArray(value)) {
      value.forEach((item) => walk(item, depth + 1));
      return;
    }
    const record = value as Record<string, unknown>;
    if (!(selfId && record.id === selfId)) {
      for (const entry of SENSITIVE_FIELDS) {
        const value = record[entry.field];
        if (
          typeof value === 'string' &&
          value.length > 0 &&
          !allowed(entry.permission)
        ) {
          const replacement = entry.mask(value);
          masked.push({ [entry.field]: replacement });
          record[entry.field] = replacement;
        }
      }
    }
    Object.values(record).forEach((item) => walk(item, depth + 1));
  };
  walk(payload, 0);
  return { masked };
};
