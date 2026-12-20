import { describe, expect, it } from 'vitest';
import { meetsPasswordPolicy, passwordProblems } from './password-policy';

describe('password policy hint', () => {
  it('accepts a password with enough characters of enough classes', () => {
    expect(meetsPasswordPolicy('Str0ng!pass')).toBe(true);
    expect(meetsPasswordPolicy('Abcd1234')).toBe(true);
    expect(meetsPasswordPolicy('abcd1234')).toBe(false);
  });

  it('names what is wrong with a weak password', () => {
    expect(passwordProblems('Sh0r!t')).toEqual(['至少 8 位']);
    expect(passwordProblems('onlylowercase')).toEqual(['包含大写字母、小写字母、数字、符号中的 3 类']);
    expect(passwordProblems('')).toEqual(['至少 8 位', '包含大写字母、小写字母、数字、符号中的 3 类']);
    expect(meetsPasswordPolicy('Sh0r!t')).toBe(false);
  });
});
