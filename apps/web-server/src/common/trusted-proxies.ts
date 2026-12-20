export const parseTrustedProxies = (value: string | undefined): string[] =>
  (value ?? '')
    .split(',')
    .map(address => address.trim())
    .filter(Boolean);
