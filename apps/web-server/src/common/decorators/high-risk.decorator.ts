import { SetMetadata } from '@nestjs/common';

export const IS_HIGH_RISK_KEY = 'isHighRisk';

export const HighRisk = () => SetMetadata(IS_HIGH_RISK_KEY, true);
