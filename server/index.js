const dotenv = require("dotenv");
dotenv.config();

const { pool } = require("./db");
const { createUrlCache } = require("./cache");
const { createApp } = require("./app");

const PORT = Number.parseInt(process.env.PORT || "8080", 10);
const JWT_SECRET = process.env.JWT_SECRET;
const cache = createUrlCache();

async function startServer() {
  if (!JWT_SECRET) {
    throw new Error("JWT_SECRET is required");
  }
  if (
    process.env.NODE_ENV === "production" &&
    (JWT_SECRET.length < 32 ||
      ["change-me", "your_secret_key"].includes(JWT_SECRET.toLowerCase()))
  ) {
    throw new Error("Production JWT_SECRET must be a strong, unique value");
  }
  if (JWT_SECRET.length < 32) {
    console.warn("JWT_SECRET is short; use a random 32+ character value");
  }

  await pool.query("SELECT 1");
  await cache.connect();
  if (process.env.NODE_ENV === "production" && cache.status !== "connected") {
    throw new Error("Redis must be configured and available in production");
  }

  const app = createApp({ pool, cache, jwtSecret: JWT_SECRET });
  const server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });

  async function shutdown(signal) {
    console.log(`${signal} received; shutting down`);
    server.close(async (error) => {
      if (error) console.error("HTTP server shutdown failed:", error);
      try {
        await cache.close();
        await pool.end();
        process.exit(error ? 1 : 0);
      } catch (shutdownError) {
        console.error("Service shutdown failed:", shutdownError);
        process.exit(1);
      }
    });
  }

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

startServer().catch((error) => {
  console.error("Unable to start server:", error);
  process.exit(1);
});
