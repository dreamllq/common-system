import { SetMetadata } from '@nestjs/common';

export const IS_DATA_SCOPED_KEY = 'isDataScoped';

export const DataScoped = () => SetMetadata(IS_DATA_SCOPED_KEY, true);
