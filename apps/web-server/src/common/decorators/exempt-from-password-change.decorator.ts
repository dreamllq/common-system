import { SetMetadata } from '@nestjs/common';

export const IS_EXEMPT_FROM_PASSWORD_CHANGE_KEY = 'isExemptFromPasswordChange';

export const ExemptFromPasswordChange = () =>
  SetMetadata(IS_EXEMPT_FROM_PASSWORD_CHANGE_KEY, true);
