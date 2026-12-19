import 'reflect-metadata';
import { DataSource, DataSourceOptions } from 'typeorm';
import * as dotenv from 'dotenv';

dotenv.config();

const isCompiled = __filename.endsWith('.js');

if (!isCompiled) {
  require('tsconfig-paths/register');
}

export const dataSourceOptions: DataSourceOptions = {
  type: 'mysql',
  host: process.env.LWS_MYSQL_HOST,
  port: Number(process.env.LWS_MYSQL_PORT),
  username: process.env.LWS_MYSQL_USERNAME,
  password: process.env.LWS_MYSQL_PASSWORD,
  database: process.env.LWS_MYSQL_DATABASE,
  entities: [isCompiled ? 'dist/**/*.entity.js' : 'src/**/*.entity.ts'],
  migrations: [isCompiled ? 'dist/migration/*.js' : 'src/migration/*.ts'],
  invalidWhereValuesBehavior: { undefined: 'ignore', null: 'sql-null' },
  logging: ['error']
};

export const AppDataSource = new DataSource(dataSourceOptions);
