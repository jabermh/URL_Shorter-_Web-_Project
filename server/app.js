const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { randomBytes } = require("crypto");
const { v4: uuidv4 } = require("uuid");
const geoip = require("geoip-lite");
const UAParser = require("ua-parser-js");
const swaggerUi = require("swagger-ui-express");
const openapi = require("./openapi");

const RESERVED_SLUGS = new Set([
  "api-docs",
  "health",
  "login",
  "openapi.json",
  "r",
  "register",
  "shorten",
  "user",
]);
const ALIAS_PATTERN = /^[A-Za-z0-9_-]{3,32}$/;

function respondError(res, statusCode, code, message) {
  return res.status(statusCode).json({ success: false, code, error: message });
}

function respondSuccess(res, statusCode, data) {
  return res.status(statusCode).json({ success: true, data });
}

function validateEmail(email) {
  return (
    typeof email === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  );
}

function validatePassword(password) {
  return typeof password === "string" && password.length >= 6;
}

function validateUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function validateAlias(alias) {
  return (
    typeof alias === "string" &&
    ALIAS_PATTERN.test(alias) &&
    !RESERVED_SLUGS.has(alias.toLowerCase())
  );
}

function parseExpiration(value) {
  if (value === undefined || value === null || value === "") {
    return { valid: true, value: null };
  }

  if (typeof value !== "string") {
    return { valid: false, value: null };
  }

  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp) || timestamp <= Date.now()) {
    return { valid: false, value: null };
  }

  return { valid: true, value: new Date(timestamp).toISOString() };
}

function generateSlug() {
  return randomBytes(6).toString("base64url");
}

function getClickMetadata(req) {
  const userAgent = req.get("user-agent") || "";
  const parsedAgent = new UAParser(userAgent).getResult();
  const ip = (req.ip || "").replace(/^::ffff:/, "");
  const location = ip ? geoip.lookup(ip) : null;
  const referrer = req.get("referer");

  return {
    countryCode: location?.country || null,
    region: location?.region || null,
    city: location?.city || null,
    deviceType:
      parsedAgent.device.type || (userAgent ? "desktop" : "unknown"),
    browser: parsedAgent.browser.name || "Unknown",
    operatingSystem: parsedAgent.os.name || "Unknown",
    referrer: referrer ? referrer.slice(0, 2048) : null,
  };
}

function createApp({
  pool,
  cache,
  jwtSecret = process.env.JWT_SECRET,
  baseUrl = process.env.BASE_URL || `http://localhost:${process.env.PORT || 8080}`,
  corsOrigins = process.env.CORS_ORIGINS,
  logger = console,
}) {
  if (!pool || typeof pool.query !== "function") {
    throw new TypeError("A PostgreSQL pool is required");
  }
  if (
    !cache ||
    typeof cache.get !== "function" ||
    typeof cache.set !== "function" ||
    typeof cache.delete !== "function"
  ) {
    throw new TypeError("A URL cache is required");
  }
  if (!jwtSecret) {
    throw new Error("JWT_SECRET is required");
  }

  const app = express();
  const allowedOrigins = corsOrigins
    ? corsOrigins.split(",").map((origin) => origin.trim())
    : ["http://localhost:5173", "http://127.0.0.1:5173"];

  const proxyHops = Number.parseInt(process.env.TRUST_PROXY || "", 10);
  if (Number.isInteger(proxyHops) && proxyHops > 0) {
    app.set("trust proxy", proxyHops);
  }

  app.use(express.json({ limit: "16kb" }));
  app.use(cors({ origin: allowedOrigins, credentials: true }));
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openapi));
  app.get("/openapi.json", (_req, res) => res.json(openapi));

  app.get("/health", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      return respondSuccess(res, 200, {
        database: "connected",
        redis: cache.status || "disabled",
      });
    } catch (error) {
      logger.error("Health check failed:", error);
      return respondError(res, 503, "SERVICE_UNAVAILABLE", "Database unavailable");
    }
  });

  function authMiddleware(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return respondError(
        res,
        401,
        "UNAUTHORIZED",
        "Missing or invalid authorization header"
      );
    }

    try {
      req.user = jwt.verify(authHeader.slice(7), jwtSecret);
      return next();
    } catch {
      return respondError(res, 401, "UNAUTHORIZED", "Invalid or expired token");
    }
  }

  app.post("/register", async (req, res) => {
    const { email, password } = req.body || {};
    if (!validateEmail(email)) {
      return respondError(res, 400, "INVALID_EMAIL", "Invalid email address");
    }
    if (!validatePassword(password)) {
      return respondError(
        res,
        400,
        "INVALID_PASSWORD",
        "Password must be at least 6 characters"
      );
    }

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const hashedPassword = await bcrypt.hash(password, 10);
      const userId = uuidv4();
      await pool.query(
        "INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3)",
        [userId, normalizedEmail, hashedPassword]
      );
      return respondSuccess(res, 201, {
        user_id: userId,
        message: "User registered successfully",
      });
    } catch (error) {
      if (error.code === "23505") {
        return respondError(res, 409, "EMAIL_EXISTS", "Email already registered");
      }
      logger.error("Registration failed:", error);
      return respondError(res, 500, "REGISTRATION_ERROR", "Failed to register user");
    }
  });

  app.post("/login", async (req, res) => {
    const { email, password } = req.body || {};
    if (!validateEmail(email) || !validatePassword(password)) {
      return respondError(
        res,
        400,
        "INVALID_CREDENTIALS",
        "Invalid email or password"
      );
    }

    try {
      const result = await pool.query(
        "SELECT id, email, password_hash FROM users WHERE email = $1 LIMIT 1",
        [email.trim().toLowerCase()]
      );
      if (result.rowCount === 0) {
        return respondError(res, 401, "LOGIN_FAILED", "Invalid email or password");
      }

      const user = result.rows[0];
      if (!(await bcrypt.compare(password, user.password_hash))) {
        return respondError(res, 401, "LOGIN_FAILED", "Invalid email or password");
      }

      const token = jwt.sign(
        { user_id: user.id, email: user.email },
        jwtSecret,
        { expiresIn: "24h" }
      );
      return respondSuccess(res, 200, { token, user_id: user.id });
    } catch (error) {
      logger.error("Login failed:", error);
      return respondError(res, 500, "LOGIN_ERROR", "Unable to sign in");
    }
  });

  app.post("/shorten", authMiddleware, async (req, res) => {
    const { url, alias, expiresAt } = req.body || {};
    const userId = req.user && req.user.user_id;
    if (!userId) {
      return respondError(res, 401, "UNAUTHORIZED", "Invalid user token");
    }
    if (!validateUrl(url)) {
      return respondError(
        res,
        400,
        "INVALID_URL",
        "URL must start with http:// or https://"
      );
    }
    if (alias !== undefined && alias !== "" && !validateAlias(alias)) {
      return respondError(
        res,
        400,
        "INVALID_ALIAS",
        "Aliases must be 3-32 letters, numbers, underscores, or hyphens and cannot use reserved names"
      );
    }

    const expiration = parseExpiration(expiresAt);
    if (!expiration.valid) {
      return respondError(
        res,
        400,
        "INVALID_EXPIRATION",
        "Expiration must be a valid future date and time"
      );
    }

    const customAlias = typeof alias === "string" && alias.length > 0;
    try {
      if (!customAlias && !expiration.value) {
        const existing = await pool.query(
          `SELECT id, slug, expires_at FROM urls
           WHERE original_url = $1 AND user_id = $2 AND expires_at IS NULL
           ORDER BY created_at DESC LIMIT 1`,
          [url, userId]
        );
        if (existing.rowCount > 0) {
          const row = existing.rows[0];
          const slug = row.slug || row.id;
          await cache.set(slug, {
            id: row.id,
            slug,
            originalUrl: url,
            expiresAt: row.expires_at,
          });
          return respondSuccess(res, 200, {
            id: row.id,
            slug,
            short_url: `${baseUrl.replace(/\/+$/, "")}/${slug}`,
            expires_at: row.expires_at,
          });
        }
      }

      let created;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const slug = customAlias ? alias : generateSlug();
        try {
          const result = await pool.query(
            `INSERT INTO urls (id, slug, original_url, user_id, expires_at)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id, slug, expires_at`,
            [uuidv4(), slug, url, userId, expiration.value]
          );
          created = result.rows[0];
          break;
        } catch (error) {
          if (error.code === "23505") {
            if (customAlias) {
              return respondError(
                res,
                409,
                "ALIAS_TAKEN",
                "That short-link alias is already in use"
              );
            }
            if (attempt < 4) continue;
          }
          throw error;
        }
      }

      if (!created) {
        return respondError(
          res,
          503,
          "SLUG_GENERATION_FAILED",
          "Could not allocate a unique short link; please try again"
        );
      }

      const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");
      const shortUrl = `${normalizedBaseUrl}/${created.slug}`;
      await cache.set(created.slug, {
        id: created.id,
        slug: created.slug,
        originalUrl: url,
        expiresAt: created.expires_at,
      });
      return respondSuccess(res, 201, {
        id: created.id,
        slug: created.slug,
        short_url: shortUrl,
        expires_at: created.expires_at,
      });
    } catch (error) {
      logger.error("Short URL creation failed:", error);
      return respondError(res, 500, "SHORTEN_ERROR", "Failed to create short URL");
    }
  });

  async function redirectShortLink(req, res) {
    const slug = req.params.code || req.params.id;
    if (!slug) {
      return respondError(res, 400, "INVALID_URL_ID", "Invalid URL ID");
    }

    try {
      let link = await cache.get(slug);
      if (!link) {
        const result = await pool.query(
          `SELECT id, slug, original_url, expires_at
           FROM urls WHERE slug = $1 LIMIT 1`,
          [slug]
        );
        if (result.rowCount === 0) {
          return respondError(res, 404, "URL_NOT_FOUND", "Short URL not found");
        }
        const row = result.rows[0];
        link = {
          id: row.id,
          slug: row.slug || row.id,
          originalUrl: row.original_url,
          expiresAt: row.expires_at,
        };
        await cache.set(slug, link);
      }

      if (link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now()) {
        await cache.delete(slug);
        return respondError(res, 410, "URL_EXPIRED", "This short link has expired");
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const updated = await client.query(
          "UPDATE urls SET clicks = clicks + 1 WHERE id = $1 RETURNING id",
          [link.id]
        );
        if (updated.rowCount === 0) {
          await client.query("ROLLBACK");
          await cache.delete(slug);
          return respondError(res, 404, "URL_NOT_FOUND", "Short URL not found");
        }

        const metadata = getClickMetadata(req);
        await client.query(
          `INSERT INTO click_events
            (url_id, country_code, region, city, device_type, browser, operating_system, referrer)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            link.id,
            metadata.countryCode,
            metadata.region,
            metadata.city,
            metadata.deviceType,
            metadata.browser,
            metadata.operatingSystem,
            metadata.referrer,
          ]
        );
        await client.query("COMMIT");
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          logger.error("Click tracking rollback failed:", rollbackError);
        }
        throw error;
      } finally {
        client.release();
      }

      return res.redirect(302, link.originalUrl);
    } catch (error) {
      logger.error("Short URL redirect failed:", error);
      return respondError(res, 500, "REDIRECT_ERROR", "Failed to redirect");
    }
  }

  app.get("/r/:id", redirectShortLink);
  app.get("/:code", redirectShortLink);

  app.get("/user/urls", authMiddleware, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT id, slug, original_url AS url, user_id, created_at, clicks, expires_at
         FROM urls WHERE user_id = $1 ORDER BY created_at DESC`,
        [req.user.user_id]
      );
      return respondSuccess(res, 200, result.rows);
    } catch (error) {
      logger.error("Fetching URLs failed:", error);
      return respondError(res, 500, "FETCH_URLS_ERROR", "Unable to fetch user URLs");
    }
  });

  app.get("/user/analytics", authMiddleware, async (req, res) => {
    const userId = req.user.user_id;
    try {
      const [summary, countries, devices, browsers, daily] = await Promise.all([
        pool.query(
          `SELECT COUNT(*)::int AS total_links,
                  COALESCE(SUM(clicks), 0)::bigint AS total_clicks
           FROM urls WHERE user_id = $1`,
          [userId]
        ),
        pool.query(
          `SELECT COALESCE(e.country_code, 'Unknown') AS label, COUNT(*)::int AS clicks
           FROM click_events e JOIN urls u ON u.id = e.url_id
           WHERE u.user_id = $1 GROUP BY 1 ORDER BY clicks DESC LIMIT 6`,
          [userId]
        ),
        pool.query(
          `SELECT COALESCE(e.device_type, 'unknown') AS label, COUNT(*)::int AS clicks
           FROM click_events e JOIN urls u ON u.id = e.url_id
           WHERE u.user_id = $1 GROUP BY 1 ORDER BY clicks DESC LIMIT 6`,
          [userId]
        ),
        pool.query(
          `SELECT COALESCE(e.browser, 'Unknown') AS label, COUNT(*)::int AS clicks
           FROM click_events e JOIN urls u ON u.id = e.url_id
           WHERE u.user_id = $1 GROUP BY 1 ORDER BY clicks DESC LIMIT 6`,
          [userId]
        ),
        pool.query(
          `SELECT days.day::date AS date, COALESCE(clicks.total, 0)::int AS clicks
           FROM generate_series(
             CURRENT_DATE - INTERVAL '6 days',
             CURRENT_DATE,
             INTERVAL '1 day'
           ) AS days(day)
           LEFT JOIN (
             SELECT clicked_at::date AS date, COUNT(*) AS total
             FROM click_events e JOIN urls u ON u.id = e.url_id
             WHERE u.user_id = $1
               AND clicked_at >= CURRENT_DATE - INTERVAL '6 days'
             GROUP BY clicked_at::date
           ) AS clicks ON clicks.date = days.day::date
           ORDER BY days.day`,
          [userId]
        ),
      ]);

      return respondSuccess(res, 200, {
        ...(summary.rows[0] || { total_links: 0, total_clicks: 0 }),
        countries: countries.rows,
        devices: devices.rows,
        browsers: browsers.rows,
        daily: daily.rows,
      });
    } catch (error) {
      logger.error("Fetching analytics failed:", error);
      return respondError(res, 500, "ANALYTICS_ERROR", "Unable to fetch analytics");
    }
  });

  app.get("/user/urls/:id/analytics", authMiddleware, async (req, res) => {
    const userId = req.user.user_id;
    const { id } = req.params;
    try {
      const linkResult = await pool.query(
        `SELECT id, slug, original_url AS url, created_at, clicks, expires_at
         FROM urls WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [id, userId]
      );
      if (linkResult.rowCount === 0) {
        return respondError(res, 404, "URL_NOT_FOUND", "URL not found");
      }

      const [countries, devices, browsers, recent] = await Promise.all([
        pool.query(
          `SELECT COALESCE(country_code, 'Unknown') AS label, COUNT(*)::int AS clicks
           FROM click_events WHERE url_id = $1 GROUP BY 1 ORDER BY clicks DESC LIMIT 10`,
          [id]
        ),
        pool.query(
          `SELECT COALESCE(device_type, 'unknown') AS label, COUNT(*)::int AS clicks
           FROM click_events WHERE url_id = $1 GROUP BY 1 ORDER BY clicks DESC LIMIT 10`,
          [id]
        ),
        pool.query(
          `SELECT COALESCE(browser, 'Unknown') AS label, COUNT(*)::int AS clicks
           FROM click_events WHERE url_id = $1 GROUP BY 1 ORDER BY clicks DESC LIMIT 10`,
          [id]
        ),
        pool.query(
          `SELECT clicked_at, country_code, region, city, device_type, browser, operating_system
           FROM click_events WHERE url_id = $1 ORDER BY clicked_at DESC LIMIT 20`,
          [id]
        ),
      ]);
      return respondSuccess(res, 200, {
        url: linkResult.rows[0],
        countries: countries.rows,
        devices: devices.rows,
        browsers: browsers.rows,
        recent: recent.rows,
      });
    } catch (error) {
      logger.error("Fetching link analytics failed:", error);
      return respondError(res, 500, "ANALYTICS_ERROR", "Unable to fetch link analytics");
    }
  });

  app.delete("/user/urls/:id", authMiddleware, async (req, res) => {
    try {
      const result = await pool.query(
        "DELETE FROM urls WHERE id = $1 AND user_id = $2 RETURNING id, slug",
        [req.params.id, req.user.user_id]
      );
      if (result.rowCount === 0) {
        return respondError(res, 404, "URL_NOT_FOUND", "URL not found");
      }
      await cache.delete(result.rows[0].slug || result.rows[0].id);
      return respondSuccess(res, 200, { message: "URL deleted successfully" });
    } catch (error) {
      logger.error("Deleting URL failed:", error);
      return respondError(res, 500, "DELETE_ERROR", "Failed to delete URL");
    }
  });

  app.use((error, _req, res, _next) => {
    logger.error("Unhandled API error:", error);
    if (res.headersSent) return;
    return respondError(
      res,
      error.status || 500,
      "REQUEST_ERROR",
      error.status === 413 ? "Request body is too large" : "Request failed"
    );
  });

  return app;
}

module.exports = {
  createApp,
  parseExpiration,
  validateAlias,
  validateUrl,
};
