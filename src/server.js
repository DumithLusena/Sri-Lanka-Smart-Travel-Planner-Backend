"use strict";

const config = require("./config/env");
const db = require("./config/database");
const { createApp } = require("./app");

const app = createApp();

const server = app.listen(config.port, "0.0.0.0", async () => {
  console.log(
    `Sri Lanka Smart Travel Planner API listening on http://localhost:${config.port}/api`,
  );
  try {
    await db.ping();
    console.log(
      `MySQL connected (${config.db.host}:${config.db.port}/${config.db.database})`,
    );
  } catch (err) {
    console.error(
      `MySQL is not reachable: ${err.message}. Check DB_* settings in .env`,
    );
  }
});

function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  server.close(async () => {
    await db.close().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
