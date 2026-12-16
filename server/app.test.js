const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const { createApp } = require("./app");
const { parseExpiration, validateAlias } = require("./app");

const SECRET = "a-test-secret-that-is-long-enough-for-unit-tests";
const USER_ID = "user-test";

function createHarness({ cachedLink = null, aliasConflict = false } = {}) {
  const statements = [];
  const cacheWrites = [];
  const cacheDeletes = [];
  const logger = { error() {}, info() {}, warn() {} };
  const cache = {
    status: "disabled",
    async get() {
      return cachedLink;
    },
    async set(slug, value) {
      cacheWrites.push({ slug, value });
    },
    async delete(slug) {
      cacheDeletes.push(slug);
    },
  };
  const pool = {
    async query(sql, values = []) {
      const statement = sql.replace(/\s+/g, " ").trim();
      statements.push({ statement, values });
      if (statement.startsWith("INSERT INTO urls")) {
        if (aliasConflict) {
          const error = new Error("duplicate slug");
          error.code = "23505";
          throw error;
        }
        return {
          rowCount: 1,
          rows: [
            {
              id: values[0],
              slug: values[1],
              expires_at: values[4],
            },
          ],
        };
      }
      if (statement.includes("WHERE original_url = $1")) {
        return { rowCount: 0, rows: [] };
      }
      return { rowCount: 0, rows: [] };
    },
    async connect() {
      return {
        async query(sql, values = []) {
          const statement = sql.replace(/\s+/g, " ").trim();
          statements.push({ statement, values });
          if (statement.startsWith("UPDATE urls")) {
            return { rowCount: 1, rows: [{ id: values[0] }] };
          }
          return { rowCount: 1, rows: [] };
        },
        release() {},
      };
    },
  };
  const app = createApp({
    pool,
    cache,
    jwtSecret: SECRET,
    baseUrl: "https://short.example",
    corsOrigins: "http://localhost:5173",
    logger,
  });
  const token = jwt.sign({ user_id: USER_ID, email: "test@example.com" }, SECRET);

  return { app, token, statements, cacheWrites, cacheDeletes };
}

test("custom aliases are validated and reserved paths are rejected", () => {
  assert.equal(validateAlias("project-42"), true);
  assert.equal(validateAlias("a"), false);
  assert.equal(validateAlias("shorten"), false);
  assert.equal(validateAlias("bad/slug"), false);
});

test("expiration accepts no expiry and future timestamps only", () => {
  assert.deepEqual(parseExpiration(undefined), { valid: true, value: null });
  assert.equal(parseExpiration(new Date(Date.now() + 60_000).toISOString()).valid, true);
  assert.equal(parseExpiration(new Date(Date.now() - 60_000).toISOString()).valid, false);
  assert.equal(parseExpiration("not-a-date").valid, false);
});

test("shorten creates a custom alias, returns its redirect URL, and warms the cache", async () => {
  const harness = createHarness();
  const response = await request(harness.app)
    .post("/shorten")
    .set("Authorization", `Bearer ${harness.token}`)
    .send({
      url: "https://example.com/a-long-page",
      alias: "project-42",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.data.slug, "project-42");
  assert.equal(response.body.data.short_url, "https://short.example/project-42");
  assert.equal(harness.cacheWrites[0].slug, "project-42");
  assert.ok(harness.cacheWrites[0].value.expiresAt);
});

test("shorten rejects duplicate aliases with a conflict response", async () => {
  const harness = createHarness({ aliasConflict: true });
  const response = await request(harness.app)
    .post("/shorten")
    .set("Authorization", `Bearer ${harness.token}`)
    .send({ url: "https://example.com", alias: "project-42" });

  assert.equal(response.status, 409);
  assert.equal(response.body.code, "ALIAS_TAKEN");
});

test("expired cached links return 410 and are evicted without recording a click", async () => {
  const harness = createHarness({
    cachedLink: {
      id: "url-1",
      slug: "old-link",
      originalUrl: "https://example.com",
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    },
  });
  const response = await request(harness.app).get("/old-link");

  assert.equal(response.status, 410);
  assert.equal(response.body.code, "URL_EXPIRED");
  assert.deepEqual(harness.cacheDeletes, ["old-link"]);
  assert.equal(
    harness.statements.some(({ statement }) => statement.startsWith("UPDATE urls")),
    false
  );
});

test("redirects record a click event and preserve the legacy redirect path", async () => {
  const harness = createHarness({
    cachedLink: {
      id: "url-1",
      slug: "project-42",
      originalUrl: "https://example.com/destination",
      expiresAt: null,
    },
  });
  const response = await request(harness.app)
    .get("/project-42")
    .set(
      "User-Agent",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36"
    );

  assert.equal(response.status, 302);
  assert.equal(response.headers.location, "https://example.com/destination");
  const event = harness.statements.find(({ statement }) =>
    statement.startsWith("INSERT INTO click_events")
  );
  assert.ok(event);
  assert.equal(event.values[4], "desktop");
  assert.match(event.values[5], /Chrome/);
  assert.equal(event.statement.includes("ip_address"), false);

  const legacyResponse = await request(harness.app).get("/r/project-42");
  assert.equal(legacyResponse.status, 302);
  assert.equal(legacyResponse.headers.location, "https://example.com/destination");
});

test("analytics summary requires a token and returns the dashboard breakdown shape", async () => {
  const harness = createHarness();
  const unauthorized = await request(harness.app).get("/user/analytics");
  assert.equal(unauthorized.status, 401);

  const response = await request(harness.app)
    .get("/user/analytics")
    .set("Authorization", `Bearer ${harness.token}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.total_links, 0);
  assert.equal(response.body.data.total_clicks, 0);
  assert.deepEqual(response.body.data.countries, []);
  assert.deepEqual(response.body.data.devices, []);
  assert.deepEqual(response.body.data.daily, []);
});

test("Swagger JSON is served without authentication", async () => {
  const harness = createHarness();
  const response = await request(harness.app).get("/openapi.json");

  assert.equal(response.status, 200);
  assert.ok(response.body.paths["/shorten"]);
  assert.ok(response.body.paths["/{code}"]);
});
