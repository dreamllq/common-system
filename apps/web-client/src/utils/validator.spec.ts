import { describe, expect, it } from 'vitest';
import { isExcel, isImage, isPdf } from './validator';

describe('validator', () => {
  describe('isImage', () => {
    it.each(['png', 'jpg', 'jpeg', 'gif'])('accepts %s', (ext) => {
      expect(isImage(ext)).toBe(true);
    });

    it.each(['webp', 'svg', 'bmp', 'PNG', undefined])('rejects %s', (ext) => {
      expect(isImage(ext)).toBe(false);
    });
  });

  describe('isExcel', () => {
    it.each(['xls', 'xlsx'])('accepts %s', (ext) => {
      expect(isExcel(ext)).toBe(true);
    });

    it.each(['csv', 'XLSX', ''])('rejects %s', (ext) => {
      expect(isExcel(ext)).toBe(false);
    });
  });

  describe('isPdf', () => {
    it('accepts pdf', () => {
      expect(isPdf('pdf')).toBe(true);
    });

    it('rejects other extensions', () => {
      expect(isPdf('doc')).toBe(false);
      expect(isPdf(undefined)).toBe(false);
    });
  });
});
