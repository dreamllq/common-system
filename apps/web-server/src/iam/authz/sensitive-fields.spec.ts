import { describe, expect, it } from 'vitest';
import {
  FIELD_PERMISSIONS,
  maskPhone,
  maskSensitiveFields,
} from './sensitive-fields';

describe('sensitive fields', () => {
  it('keeps the first three and the last four digits of a phone number', () => {
    expect(maskPhone('13800001234')).toBe('138****1234');
    expect(maskPhone('+86 138 0000 1234')).toBe('+86****1234');
    expect(maskPhone('12345')).toBe('****');
    expect(maskPhone('')).toBe('');
  });

  it('names the permission that lets an account see the field in clear', () => {
    expect(FIELD_PERMISSIONS).toEqual(['sensitive_mobile']);
  });

  it('masks the field wherever it is nested, in lists and in wrapped responses', () => {
    const body = {
      data: {
        list: [
          { id: 'u1', mobile: '13800001234' },
          { id: 'u2', mobile: '13900005678', dept: { name: 'x' } },
        ],
        page: { rows: [[{ mobile: '13700000000' }]] },
      },
    };

    const result = maskSensitiveFields(body, () => false);

    expect(result.masked).toEqual([
      { mobile: '138****1234' },
      { mobile: '139****5678' },
      { mobile: '137****0000' },
    ]);
    expect(body.data.list[1].mobile).toBe('139****5678');
    expect(body.data.list[1].dept.name).toBe('x');
  });

  it('leaves the field alone for an account that holds the permission and for its own record', () => {
    const body = {
      list: [
        { id: 'me', mobile: '13800001234' },
        { id: 'u2', mobile: '13900005678' },
      ],
    };

    expect(
      maskSensitiveFields(
        { list: [{ id: 'u9', mobile: '13800001234' }] },
        () => true,
      ).masked,
    ).toEqual([]);
    expect(maskSensitiveFields(body, () => false, 'me').masked).toEqual([
      { mobile: '139****5678' },
    ]);
    expect(body.list[0].mobile).toBe('13800001234');
  });

  it('survives cycles, deep structures and values that are not strings', () => {
    const node: Record<string, unknown> = { id: 'n1', mobile: 12 };
    const body: Record<string, unknown> = { list: [node], self: null };
    body.self = body;
    let deep: Record<string, unknown> = { mobile: '13800001234' };
    const leaf = deep;
    for (let index = 0; index < 10; index += 1) {
      deep = { child: deep };
    }
    body.deep = deep;

    expect(() => maskSensitiveFields(body, () => false)).not.toThrow();
    expect(node.mobile).toBe(12);
    expect(leaf.mobile).toBe('138****1234');
  });
});
