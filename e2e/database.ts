// Its own database, never the dev server's: that one may hold a copy of prod.
export const e2eDatabaseEnv = {
  DATABASE_URL:
    process.env.E2E_DATABASE_URL ??
    "postgresql:///open_caddie_e2e?host=/var/run/postgresql",
  DATABASE_DRIVER: "node-postgres",
};
