import { Strategy } from 'passport-local';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly authService: AuthService) {
    super({ passReqToCallback: true });
  }

  async validate(request: Request, username: string, password: string): Promise<any> {
    const user = await this.authService.validateUser(username, password, request);
    if (!user) {
      throw new UnauthorizedException();
    }
    return user;
  }
}
