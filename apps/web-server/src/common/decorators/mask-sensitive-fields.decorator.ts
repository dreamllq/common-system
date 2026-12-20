import { SetMetadata } from '@nestjs/common';

export const MASKS_SENSITIVE_FIELDS_KEY = 'masksSensitiveFields';

export const MaskSensitiveFields = () =>
  SetMetadata(MASKS_SENSITIVE_FIELDS_KEY, true);
