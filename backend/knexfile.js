import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

export default {
  client: 'pg',
  connection: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: Number(process.env.POSTGRES_PORT || 5432),
    database: process.env.POSTGRES_DB || 'pawconnect',
    user: process.env.POSTGRES_USER || 'pawconnect',
    password: process.env.POSTGRES_PASSWORD || 'pawconnect_local_dev_pw',
  },
  migrations: {
    directory: path.resolve(__dirname, 'src/db/migrations'),
    tableName: 'knex_migrations',
  },
};
