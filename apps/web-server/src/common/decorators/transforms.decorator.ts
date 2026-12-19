import { Transform } from 'class-transformer';

export const ToBoolean = () => Transform(({ value }) => value === true || value === 'true' || value === 1 || value === '1');

export const ToStringArray = () => Transform(({ value }) => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  return Array.isArray(value) ? value : [value];
});
