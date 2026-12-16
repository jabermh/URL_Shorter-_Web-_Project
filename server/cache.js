const { createClient } = require("redis");

function createUrlCache({
  url = process.env.REDIS_URL,
  logger = console,
  clientFactory = createClient,
  defaultTtlSeconds = (() => {
    const configured = Number.parseInt(
      process.env.REDIRECT_CACHE_TTL_SECONDS || "300",
      10
    );
    return Number.isInteger(configured) && configured > 0 ? configured : 300;
  })(),
} = {}) {
  let client = null;
  let status = "disabled";

  async function connect() {
    if (!url) {
      status = "disabled";
      logger.warn("REDIS_URL is not set; URL caching is disabled");
      return;
    }

    client = clientFactory({ url });
    client.on("error", (error) => {
      status = "unavailable";
      logger.error("Redis client error:", error);
    });
    client.on("ready", () => {
      status = "connected";
    });

    try {
      await client.connect();
      status = "connected";
      logger.info("Redis connected");
    } catch (error) {
      status = "unavailable";
      logger.error("Unable to connect to Redis:", error);
      throw error;
    }
  }

  async function get(slug) {
    if (!client || !client.isReady) return null;

    try {
      const cached = await client.get(`shorty:url:${slug}`);
      if (!cached) return null;
      const value = JSON.parse(cached);
      if (!value.id || !value.originalUrl) {
        logger.error("Redis returned an invalid URL cache entry");
        return null;
      }
      return value;
    } catch (error) {
      status = "unavailable";
      logger.error("Redis URL cache read failed:", error);
      return null;
    }
  }

  async function set(slug, value) {
    if (!client || !client.isReady) return;

    const hasExpiry =
      value.expiresAt !== undefined && value.expiresAt !== null;
    const expiresAt = hasExpiry ? new Date(value.expiresAt).getTime() : null;
    if (hasExpiry && (!Number.isFinite(expiresAt) || expiresAt <= Date.now())) {
      return;
    }
    const ttl = hasExpiry
      ? Math.ceil((expiresAt - Date.now()) / 1000)
      : defaultTtlSeconds;
    if (!Number.isFinite(ttl) || ttl <= 0) return;

    try {
      await client.set(`shorty:url:${slug}`, JSON.stringify(value), {
        EX: ttl,
      });
    } catch (error) {
      status = "unavailable";
      logger.error("Redis URL cache write failed:", error);
    }
  }

  async function remove(slug) {
    if (!client || !client.isReady) return;

    try {
      await client.del(`shorty:url:${slug}`);
    } catch (error) {
      status = "unavailable";
      logger.error("Redis URL cache invalidation failed:", error);
    }
  }

  async function close() {
    if (!client || !client.isOpen) return;
    try {
      await client.quit();
      status = "closed";
    } catch (error) {
      logger.error("Redis shutdown failed:", error);
      throw error;
    }
  }

  return {
    connect,
    get,
    set,
    delete: remove,
    close,
    get status() {
      return status;
    },
  };
}

module.exports = { createUrlCache };
