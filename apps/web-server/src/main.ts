import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { parseTrustedProxies } from './common/trusted-proxies';
import { AllExceptionsFilter } from './filters/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  const corsOrigins = (process.env.LWS_CORS_ORIGINS || '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);
  if (corsOrigins.length > 0) {
    app.enableCors({ origin: corsOrigins, credentials: true });
  }

  const trustedProxies = parseTrustedProxies(process.env.LWS_TRUSTED_PROXIES);
  app.set('trust proxy', trustedProxies.length > 0 ? trustedProxies : false);

  app.setGlobalPrefix('/api');
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  if (swaggerEnabled()) {
    const config = new DocumentBuilder()
      .setTitle('server')
      .setDescription('The server API description')
      .setVersion('1.0')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('swagger', app, document);
  }

  await app.listen(parseInt(process.env.LWS_PORT, 10) || 3000);
}

function swaggerEnabled() {
  const flag = process.env.LWS_SWAGGER_ENABLED;
  if (flag === '1') {
    return true;
  }
  if (flag === '0') {
    return false;
  }
  return process.env.NODE_ENV !== 'production';
}

bootstrap();
