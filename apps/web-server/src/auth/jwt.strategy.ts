import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';
import { jwtConstants } from 'src/iam/jwt.constants';
import { ACCESS_TOKEN_COOKIE, requestCookie } from 'src/iam/http';
import { AuthService } from './auth.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly authService: AuthService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([ExtractJwt.fromAuthHeaderAsBearerToken(), (request: any) => requestCookie(request, ACCESS_TOKEN_COOKIE)]),
      ignoreExpiration: false,
      secretOrKey: jwtConstants.secret
    });
  }

  async validate(payload: { sub?: string; sid?: string }) {
    return this.authService.verifyPayload(payload);
  }
}
