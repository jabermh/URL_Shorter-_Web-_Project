const test = require("node:test");
const assert = require("node:assert/strict");
const { createUrlCache } = require("./cache");

test("URL cache applies expiry-aware Redis TTLs and supports invalidation", async () => {
  const entries = new Map();
  const client = {
    isReady: false,
    isOpen: false,
    on() {},
    async connect() {
      this.isReady = true;
      this.isOpen = true;
    },
    async get(key) {
      return entries.get(key)?.value || null;
    },
    async set(key, value, options) {
      entries.set(key, { value, options });
    },
    async del(key) {
      entries.delete(key);
    },
    async quit() {
      this.isOpen = false;
      this.isReady = false;
    },
  };
  const cache = createUrlCache({
    url: "redis://localhost:6379",
    clientFactory: () => client,
    defaultTtlSeconds: 300,
    logger: { error() {}, info() {}, warn() {} },
  });
  const expiresAt = new Date(Date.now() + 30_000).toISOString();
  const value = {
    id: "url-1",
    slug: "project-42",
    originalUrl: "https://example.com",
    expiresAt,
  };

  await cache.connect();
  await cache.set("project-42", value);

  const entry = entries.get("shorty:url:project-42");
  assert.ok(entry.options.EX > 0 && entry.options.EX <= 30);
  assert.deepEqual(await cache.get("project-42"), value);

  await cache.set("expired", { ...value, expiresAt: new Date(0).toISOString() });
  assert.equal(entries.has("shorty:url:expired"), false);

  await cache.delete("project-42");
  assert.equal(await cache.get("project-42"), null);
  await cache.close();
  assert.equal(cache.status, "closed");
});

test("URL cache clearly disables itself when Redis is not configured", async () => {
  const warnings = [];
  const cache = createUrlCache({
    url: "",
    logger: { error() {}, info() {}, warn(message) { warnings.push(message); } },
  });

  await cache.connect();

  assert.equal(cache.status, "disabled");
  assert.equal(await cache.get("missing"), null);
  assert.equal(warnings.length, 1);
});
