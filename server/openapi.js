module.exports = {
  openapi: "3.0.3",
  info: {
    title: "Shorty URL Shortener API",
    version: "1.0.0",
    description:
      "Authenticated URL shortening, redirects, link management, and click analytics.",
  },
  servers: [{ url: "/" }],
  tags: [
    { name: "Authentication" },
    { name: "Links" },
    { name: "Analytics" },
    { name: "System" },
  ],
  paths: {
    "/health": {
      get: {
        tags: ["System"],
        summary: "Check API and database availability",
        responses: {
          200: { description: "API and database are available" },
          503: { description: "Database unavailable" },
        },
      },
    },
    "/register": {
      post: {
        tags: ["Authentication"],
        summary: "Create an account",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string", minLength: 6 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Account created" },
          400: { description: "Invalid email or password" },
          409: { description: "Email already registered" },
        },
      },
    },
    "/login": {
      post: {
        tags: ["Authentication"],
        summary: "Sign in and receive a bearer token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Bearer token issued" },
          401: { description: "Invalid credentials" },
        },
      },
    },
    "/shorten": {
      post: {
        tags: ["Links"],
        summary: "Create a short link with an optional alias and expiry",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["url"],
                properties: {
                  url: { type: "string", format: "uri" },
                  alias: {
                    type: "string",
                    minLength: 3,
                    maxLength: 32,
                    pattern: "^[A-Za-z0-9_-]+$",
                  },
                  expiresAt: { type: "string", format: "date-time", nullable: true },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Short link created" },
          400: { description: "Invalid URL, alias, or expiry" },
          401: { description: "Bearer token required" },
          409: { description: "Alias already in use" },
        },
      },
    },
    "/{code}": {
      get: {
        tags: ["Links"],
        summary: "Redirect a short code and record a click",
        parameters: [
          {
            name: "code",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          302: { description: "Redirected to the original URL" },
          404: { description: "Short link not found" },
          410: { description: "Short link expired" },
        },
      },
    },
    "/r/{id}": {
      get: {
        tags: ["Links"],
        summary: "Legacy redirect route",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          302: { description: "Redirected to the original URL" },
          404: { description: "Short link not found" },
          410: { description: "Short link expired" },
        },
      },
    },
    "/user/urls": {
      get: {
        tags: ["Links"],
        summary: "List the authenticated user's links",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Link list" },
          401: { description: "Bearer token required" },
        },
      },
    },
    "/user/analytics": {
      get: {
        tags: ["Analytics"],
        summary: "Get the user's totals and click breakdowns",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Summary, countries, devices, browsers, and daily clicks" },
          401: { description: "Bearer token required" },
        },
      },
    },
    "/user/urls/{id}/analytics": {
      get: {
        tags: ["Analytics"],
        summary: "Get analytics for one owned link",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Link details and analytics" },
          401: { description: "Bearer token required" },
          404: { description: "Link not found" },
        },
      },
    },
    "/user/urls/{id}": {
      delete: {
        tags: ["Links"],
        summary: "Delete one owned link",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Link deleted" },
          401: { description: "Bearer token required" },
          404: { description: "Link not found" },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
};
