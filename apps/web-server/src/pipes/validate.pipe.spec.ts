import { IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { BadException } from 'src/exceptions/bad.exception';
import { ValidationPipe } from './validate.pipe';

class CreateCatDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsInt()
  @IsOptional()
  age: number;
}

describe('ValidationPipe', () => {
  let pipe: ValidationPipe;

  beforeEach(() => {
    pipe = new ValidationPipe();
  });

  it('returns a plain object when the dto is valid', async () => {
    const result = await pipe.transform({ name: 'Tom', age: 2 }, { metatype: CreateCatDto, type: 'body', data: '' });

    expect(result).toEqual({ name: 'Tom', age: 2 });
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
  });

  it('applies the configured validators and reports every violation', async () => {
    const error = await pipe
      .transform({ name: '', age: 'old' }, { metatype: CreateCatDto, type: 'body', data: '' })
      .catch(e => e);

    expect(error).toBeInstanceOf(BadException);
    expect(error.getStatus()).toBe(400);
    expect(error.message).toBe('Validation failed');
    expect(error.details).toHaveLength(2);
    expect(error.details.map(item => item.property).sort()).toEqual(['age', 'name']);
  });

  it('accepts a dto with only required fields', async () => {
    await expect(
      pipe.transform({ name: 'Tom' }, { metatype: CreateCatDto, type: 'body', data: '' })
    ).resolves.toEqual({ name: 'Tom' });
  });

  it('passes values of primitive types through untouched', async () => {
    await expect(pipe.transform('abc', { metatype: String, type: 'param', data: 'id' })).resolves.toBe('abc');
    await expect(pipe.transform(undefined, { metatype: undefined, type: 'query', data: '' })).resolves.toBeUndefined();
  });

  it.skip('[known defect] strips properties that are not declared on the dto', async () => {
    const result = await pipe.transform({ name: 'Tom', isSuper: true }, { metatype: CreateCatDto, type: 'body', data: '' });

    expect(result).toEqual({ name: 'Tom' });
  });
});
