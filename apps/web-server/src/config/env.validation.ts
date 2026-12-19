import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  LWS_MYSQL_HOST: Joi.string().required(),
  LWS_MYSQL_PORT: Joi.number().port().required(),
  LWS_MYSQL_USERNAME: Joi.string().required(),
  LWS_MYSQL_PASSWORD: Joi.string().allow('').required(),
  LWS_MYSQL_DATABASE: Joi.string().required(),
  LWS_REDIS_HOST: Joi.string().required(),
  LWS_REDIS_PORT: Joi.number().port().required(),
  LWS_REDIS_DB: Joi.number().integer().min(0).required(),
  LWS_DB_SYNCHRONIZE: Joi.string().valid('0', '1').required(),
  LWS_JWT_SECRET: Joi.string().min(32).required(),
  LWS_PORT: Joi.number().port().default(3000),
  LWS_SWAGGER_ENABLED: Joi.string().valid('0', '1').default('1'),
  LWS_CORS_ORIGINS: Joi.string().allow('').default(''),
  LWS_EXPORT_ALLOWED_HOSTS: Joi.string().allow('').default(''),
  LWS_PROTOCOL: Joi.string().valid('http', 'https').default('http'),
  LWS_HOST: Joi.string().default('127.0.0.1')
});
