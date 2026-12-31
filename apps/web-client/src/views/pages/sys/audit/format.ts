export const RESULT_LABELS: Record<string, string> = {
  success: '成功',
  failure: '失败',
  denied: '拒绝'
};

export const RESULT_TAG_TYPES: Record<string, 'success' | 'danger' | 'warning' | 'info'> = {
  success: 'success',
  failure: 'danger',
  denied: 'warning'
};

export const resultLabel = (result: string) => RESULT_LABELS[result] ?? result;
export const resultTagType = (result: string) => RESULT_TAG_TYPES[result] ?? 'info';

export const timeRange = (range: [string, string] | null | undefined) => (range ? { from: range[0], to: range[1] } : {});

export const compact = (value?: string | null) => (typeof value === 'string' && value.length > 120 ? `${value.slice(0, 120)}…` : (value ?? ''));
