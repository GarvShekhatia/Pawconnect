import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './src/config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const connection = env.db.connectionString
  ? {
      connectionString: env.db.connectionString,
      ...(env.db.ssl ? { ssl: env.db.ssl } : {}),
    }
  : {
      host: env.db.host,
      port: env.db.port,
      database: env.db.database,
      user: env.db.user,
      password: env.db.password,
      ...(env.db.ssl ? { ssl: env.db.ssl } : {}),
    };

export default {
  client: 'pg',
  connection,
  migrations: {
    directory: path.resolve(__dirname, 'src/db/migrations'),
    tableName: 'knex_migrations',
  },
};
