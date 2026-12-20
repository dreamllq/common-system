import {
  buildMessage,
  type ValidationOptions,
  registerDecorator,
} from 'class-validator';
import { isValidNetwork, isValidTimeZone } from './conditions';

const register =
  (
    name: string,
    validate: (value: unknown) => boolean,
    text: string,
    options: ValidationOptions = {},
  ): PropertyDecorator =>
  (object, propertyName) =>
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName as string,
      options,
      name,
      validator: {
        validate,
        defaultMessage: buildMessage(
          (eachPrefix) => `${eachPrefix}${text}`,
          options,
        ),
      },
    });

export const IsValidNetwork = (
  options?: ValidationOptions,
): PropertyDecorator =>
  register(
    'isValidNetwork',
    isValidNetwork,
    '必须是合法的 IP 或网段，例如 10.0.0.0/8',
    options,
  );

export const IsValidTimeZone = (
  options?: ValidationOptions,
): PropertyDecorator =>
  register(
    'isValidTimeZone',
    isValidTimeZone,
    '不是有效的时区，例如 Asia/Shanghai',
    options,
  );
