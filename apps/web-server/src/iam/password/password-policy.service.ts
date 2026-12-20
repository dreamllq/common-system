import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AUTH_POLICY, type AuthPolicy } from '../auth-policy';
import { verifyPassword } from 'src/common/password-hash';
import { IamPasswordHistory } from './iam-password-history.entity';

export const PASSWORD_ERROR_CODES = {
  tooWeak: 11020,
  reused: 11021,
  wrongCurrent: 11022
} as const;

export interface PasswordContext {
  username?: string | null;
  mobile?: string | null;
}

const CHARACTER_CLASSES: [string, RegExp][] = [
  ['大写字母', /[A-Z]/],
  ['小写字母', /[a-z]/],
  ['数字', /[0-9]/],
  ['符号', /[^A-Za-z0-9]/]
];

@Injectable()
export class PasswordPolicyService {
  constructor(
    @Inject(AUTH_POLICY) private readonly policy: AuthPolicy,
    @InjectRepository(IamPasswordHistory) private readonly repository: Repository<IamPasswordHistory>
  ) {}

  validate(plain: string, context: PasswordContext = {}): void {
    const { minLength, minCharacterClasses } = this.policy.password;
    const problems: string[] = [];
    if (typeof plain !== 'string' || plain.length < minLength) {
      problems.push(`至少 ${minLength} 位`);
    }
    const classes = CHARACTER_CLASSES.filter(([, pattern]) => pattern.test(plain)).length;
    if (classes < minCharacterClasses) {
      problems.push(`至少包含 ${minCharacterClasses} 类字符（大写字母、小写字母、数字、符号）`);
    }
    for (const [label, value] of [
      ['用户名', context.username],
      ['手机号', context.mobile]
    ] as [string, string | null | undefined][]) {
      if (value && value.length >= 4 && plain.toLowerCase().includes(value.toLowerCase())) {
        problems.push(`不能包含${label}`);
      }
    }
    if (problems.length > 0) {
      throw new HttpException({ message: `口令不符合要求：${problems.join('；')}`, code: PASSWORD_ERROR_CODES.tooWeak }, HttpStatus.BAD_REQUEST);
    }
  }

  async assertNotReused(userId: string, plain: string): Promise<void> {
    const size = this.policy.password.history;
    if (size <= 0) {
      return;
    }
    const recent = await this.repository.find({
      where: { userId },
      order: { id: 'DESC' },
      take: size
    });
    for (const entry of recent) {
      if (await verifyPassword(entry.hash, plain)) {
        throw new HttpException({ message: `最近 ${size} 次使用过的口令不能再用`, code: PASSWORD_ERROR_CODES.reused }, HttpStatus.BAD_REQUEST);
      }
    }
  }

  async record(userId: string, hash: string | null | undefined): Promise<void> {
    if (!hash) {
      return;
    }
    const size = this.policy.password.history;
    if (size <= 0) {
      await this.repository.delete({ userId });
      return;
    }
    await this.repository.insert({ userId, hash });
    const kept = await this.repository.find({ where: { userId }, order: { id: 'DESC' }, take: size, select: { id: true } });
    await this.repository
      .createQueryBuilder()
      .delete()
      .from(IamPasswordHistory)
      .where('userId = :userId', { userId })
      .andWhere('id NOT IN (:...kept)', { kept: kept.map(entry => entry.id) })
      .execute();
  }

  forget(userId: string): Promise<unknown> {
    return this.repository.delete({ userId });
  }
}
