const { Pool } = require('pg');

const pool = new Pool(
    process.env.DATABASE_URL
        ? { connectionString: process.env.DATABASE_URL }
        : {
              host: process.env.POSTGRES_HOST || 'localhost',
              port: parseInt(process.env.POSTGRES_PORT) || 5432,
              database: process.env.POSTGRES_DB || 'presenca_db',
              user: process.env.POSTGRES_USER || 'presenca_user',
              password: process.env.POSTGRES_PASSWORD || 'presenca_secret_2026',
              max: 20,
              idleTimeoutMillis: 30000,
              connectionTimeoutMillis: 2000,
          }
);

pool.on('error', (err) => {
    console.error('Erro inesperado no pool do PostgreSQL:', err);
    process.exit(-1);
});

module.exports = pool;
