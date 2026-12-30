import { authConfig } from "./auth/config";

const successEnvelope = (dataSchema: Record<string, unknown>) => ({
  type: "object",
  required: ["success", "data"],
  properties: {
    success: { type: "boolean", enum: [true] },
    data: dataSchema,
  },
});

const jsonContent = (schema: Record<string, unknown>, example?: unknown) => ({
  "application/json": {
    schema,
    ...(example !== undefined ? { example } : {}),
  },
});

const errorResponse = (description: string) => ({
  description,
  content: jsonContent({ $ref: "#/components/schemas/ApiFailure" }),
});

const protectedSecurity = [{ cookieAuth: [] }, { bearerAuth: [] }];

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

const bodyOf = (name: string, example?: Record<string, unknown>) => ({
  required: true,
  content: jsonContent(ref(name), example),
});

const jsonResponse = (description: string, schema: Record<string, unknown>) => ({
  description,
  content: jsonContent(schema),
});

const messageEnvelope = (description: string) =>
  jsonResponse(description, successEnvelope(ref("MessageResponse")));

const studentExample = {
  id: 1,
  name: "Alice Johnson",
  email: "alice.johnson@example.com",
  age: 20,
  major: "Computer Science",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const userExample = {
  id: "9b7b5c7e-1f4b-4a5e-8d3c-123456789abc",
  name: "Jane Doe",
  email: "jane@example.com",
  role: "user",
  plan: "free",
  emailVerified: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "FastNextJS API",
    version: "1.0.0",
    description: `Interactive API reference for **FastNextJS** — full-stack TypeScript starter with built-in secure auth, roles, subscription plans, and Zod validation.

### How to authenticate in Swagger UI
1. Run **POST /api/auth/login** (or **POST /api/auth/register**) with **Try it out**.
2. Copy the \`token\` value from the JSON response.
3. Click **Authorize** at the top right, paste the token under **bearerAuth**, and click Authorize.

Browser clients use the automatic **HttpOnly session cookie** (\`cookieAuth\`) — never store tokens in localStorage.`,
    license: {
      name: "MIT",
      url: "https://opensource.org/licenses/MIT",
    },
  },
  servers: [{ url: "/", description: "Current server" }],
  tags: [
    { name: "System", description: "Health and server metadata" },
    { name: "Authentication", description: "Registration, login, sessions, and password recovery" },
    { name: "Admin", description: "Admin-only user and plan management (RBAC)" },
    { name: "Billing", description: "Stripe subscriptions, Checkout sessions, Customer Portal, and signed webhooks" },
    { name: "Notes", description: "Monetized SaaS example: free tier quota (3 notes) + Pro-only unlimited notes and CSV export" },
    { name: "Students", description: "Example CRUD module (reads public, writes require auth)" },
  ],
  paths: {
    "/": {
      get: {
        tags: ["System"],
        summary: "Get API metadata",
        responses: {
          "200": jsonResponse(
            "API name, version, and available endpoints",
            successEnvelope({
              type: "object",
              properties: {
                name: { type: "string", example: "FastNextJS API" },
                version: { type: "string", example: "1.0.0" },
                endpoints: { type: "array", items: { type: "string" } },
              },
            }),
          ),
        },
      },
    },
    "/health": {
      get: {
        tags: ["System"],
        summary: "Health check",
        responses: {
          "200": jsonResponse("Backend is running", successEnvelope(ref("HealthStatus"))),
        },
      },
    },
    "/api/auth/register": {
      post: {
        tags: ["Authentication"],
        summary: "Create account and start session",
        description:
          "Creates a user, hashes the password with Argon2id, sets an HttpOnly cookie, and returns a Bearer token. In development, also returns a devVerificationToken.",
        requestBody: bodyOf("RegisterRequest", {
          name: "Jane Doe",
          email: "jane@example.com",
          password: "SuperSecret123!",
        }),
        responses: {
          "201": jsonResponse("Account created", successEnvelope(ref("AuthResult"))),
          "400": errorResponse("Validation failed (weak password, invalid email, or name)"),
          "409": errorResponse("Email already registered"),
          "429": errorResponse("Too many attempts (rate limited)"),
        },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Authentication"],
        summary: "Sign in with email and password",
        description:
          "Sets an HttpOnly session cookie and returns a Bearer token in data.token. Failed attempts are rate limited per IP; successful logins do not count against the limit.",
        requestBody: bodyOf("LoginRequest", {
          email: "jane@example.com",
          password: "SuperSecret123!",
          rememberMe: true,
        }),
        responses: {
          "200": jsonResponse("Signed in", successEnvelope(ref("AuthResult"))),
          "401": errorResponse("Invalid email or password (never reveals which)"),
          "429": errorResponse("Too many failed login attempts"),
        },
      },
    },
    "/api/auth/logout": {
      post: {
        tags: ["Authentication"],
        summary: "Sign out current session",
        description: "Revokes the current session in the database and clears the cookie. Idempotent.",
        security: protectedSecurity,
        responses: {
          "200": messageEnvelope("Signed out"),
        },
      },
    },
    "/api/auth/logout-all": {
      post: {
        tags: ["Authentication"],
        summary: "Revoke all sessions for current user",
        security: protectedSecurity,
        responses: {
          "200": messageEnvelope("Signed out of all devices"),
          "401": errorResponse("Not authenticated"),
        },
      },
    },
    "/api/auth/me": {
      get: {
        tags: ["Authentication"],
        summary: "Get current user and session",
        security: protectedSecurity,
        responses: {
          "200": jsonResponse("Current session profile", successEnvelope(ref("MeResponse"))),
          "401": errorResponse("Not authenticated or session expired/revoked"),
        },
      },
      patch: {
        tags: ["Authentication"],
        summary: "Update profile (name)",
        security: protectedSecurity,
        requestBody: bodyOf("UpdateProfileRequest"),
        responses: {
          "200": jsonResponse("Updated profile", successEnvelope(ref("MeResponse"))),
          "400": errorResponse("Validation failed"),
          "401": errorResponse("Not authenticated"),
        },
      },
    },
    "/api/auth/change-password": {
      post: {
        tags: ["Authentication"],
        summary: "Change password (revokes other sessions, rotates current token)",
        description:
          "Requires current password. Rotates your current session token and invalidates sessions on all other devices.",
        security: protectedSecurity,
        requestBody: bodyOf("ChangePasswordRequest"),
        responses: {
          "200": jsonResponse("Password changed", successEnvelope(ref("MessageWithTokenResponse"))),
          "400": errorResponse("Wrong current password or weak new password"),
          "401": errorResponse("Not authenticated"),
        },
      },
    },
    "/api/auth/sessions": {
      get: {
        tags: ["Authentication"],
        summary: "List your active sessions (devices)",
        security: protectedSecurity,
        responses: {
          "200": jsonResponse("Active sessions", successEnvelope({ type: "array", items: ref("SessionInfo") })),
          "401": errorResponse("Not authenticated"),
        },
      },
    },
    "/api/auth/sessions/{sessionId}": {
      parameters: [
        {
          name: "sessionId",
          in: "path",
          required: true,
          description: "Session UUID from GET /api/auth/sessions",
          schema: { type: "string" },
        },
      ],
      delete: {
        tags: ["Authentication"],
        summary: "Revoke one of your sessions",
        security: protectedSecurity,
        responses: {
          "204": { description: "Session revoked" },
          "401": errorResponse("Not authenticated"),
          "404": errorResponse("Session not found (or belongs to another user)"),
        },
      },
    },
    "/api/auth/forgot-password": {
      post: {
        tags: ["Authentication"],
        summary: "Request password reset link",
        description:
          "Always returns the same 200 message whether or not the email exists (prevents user enumeration). Uses Resend API when RESEND_API_KEY is set; logs to console outside production, or returns 503 in production if email delivery is not configured.",
        requestBody: bodyOf("ForgotPasswordRequest"),
        responses: {
          "200": jsonResponse("Generic confirmation (dev includes devResetToken)", successEnvelope(ref("ForgotPasswordResponse"))),
          "429": errorResponse("Too many requests"),
        },
      },
    },
    "/api/auth/reset-password": {
      post: {
        tags: ["Authentication"],
        summary: "Reset password using token",
        description: "Single-use token valid for 30 minutes. Revokes ALL existing sessions on success.",
        requestBody: bodyOf("ResetPasswordRequest"),
        responses: {
          "200": messageEnvelope("Password updated; all sessions revoked"),
          "400": errorResponse("Invalid/expired token or weak password"),
          "429": errorResponse("Too many requests"),
        },
      },
    },
    "/api/auth/verify-email": {
      post: {
        tags: ["Authentication"],
        summary: "Verify email address with token",
        requestBody: bodyOf("VerifyEmailRequest"),
        responses: {
          "200": messageEnvelope("Email verified"),
          "400": errorResponse("Invalid or expired verification token"),
        },
      },
    },
    "/api/auth/resend-verification": {
      post: {
        tags: ["Authentication"],
        summary: "Resend verification email for current user",
        security: protectedSecurity,
        responses: {
          "200": messageEnvelope("Verification status / email sent"),
          "401": errorResponse("Not authenticated"),
        },
      },
    },
    "/api/admin/users": {
      get: {
        tags: ["Admin"],
        summary: "List all users (admin only)",
        security: protectedSecurity,
        responses: {
          "200": jsonResponse("Users list", successEnvelope(ref("UsersListResponse"))),
          "401": errorResponse("Not authenticated"),
          "403": errorResponse("Admin role required"),
        },
      },
    },
    "/api/admin/users/{userId}": {
      parameters: [
        {
          name: "userId",
          in: "path",
          required: true,
          description: "Target user UUID",
          schema: { type: "string" },
        },
      ],
      patch: {
        tags: ["Admin"],
        summary: "Update user role or subscription plan (admin only)",
        description: "Changes to role revoke the target user's active sessions. Admins cannot demote themselves.",
        security: protectedSecurity,
        requestBody: bodyOf("AdminUpdateUserRequest"),
        responses: {
          "200": jsonResponse("Updated user", successEnvelope({
            type: "object",
            properties: { user: ref("PublicUser") },
          })),
          "400": errorResponse("Invalid role/plan or self-demotion blocked"),
          "401": errorResponse("Not authenticated"),
          "403": errorResponse("Admin role required"),
          "404": errorResponse("User not found"),
        },
      },
    },
    "/api/students": {
      get: {
        tags: ["Students"],
        summary: "List students (public)",
        parameters: [
          {
            name: "search",
            in: "query",
            required: false,
            description: "Case-insensitive search term",
            schema: { type: "string" },
            example: "computer",
          },
        ],
        responses: {
          "200": jsonResponse("List of students", successEnvelope({
            type: "array",
            items: ref("Student"),
          })),
        },
      },
      post: {
        tags: ["Students"],
        summary: "Create a student (requires auth)",
        security: protectedSecurity,
        requestBody: bodyOf("CreateStudentInput", {
          name: "Eve Adams",
          email: "eve@example.com",
          age: 23,
          major: "Biology",
        }),
        responses: {
          "201": jsonResponse("Student created", successEnvelope(ref("Student"))),
          "400": errorResponse("Validation failed"),
          "401": errorResponse("Authentication required"),
          "409": errorResponse("Email already exists"),
        },
      },
    },
    "/api/students/{id}": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          description: "Numeric student ID",
          schema: { type: "integer", minimum: 1 },
        },
      ],
      get: {
        tags: ["Students"],
        summary: "Get a student by ID (public)",
        responses: {
          "200": jsonResponse("Student found", successEnvelope(ref("Student"))),
          "400": errorResponse("Invalid ID format"),
          "404": errorResponse("Student not found"),
        },
      },
      put: {
        tags: ["Students"],
        summary: "Update a student (requires auth)",
        security: protectedSecurity,
        requestBody: bodyOf("UpdateStudentInput"),
        responses: {
          "200": jsonResponse("Student updated", successEnvelope(ref("Student"))),
          "400": errorResponse("Validation failed"),
          "401": errorResponse("Authentication required"),
          "404": errorResponse("Student not found"),
          "409": errorResponse("Email already exists"),
        },
      },
      patch: {
        tags: ["Students"],
        summary: "Partially update a student (requires auth)",
        security: protectedSecurity,
        requestBody: bodyOf("UpdateStudentInput"),
        responses: {
          "200": jsonResponse("Student updated", successEnvelope(ref("Student"))),
          "400": errorResponse("Validation failed or empty body"),
          "401": errorResponse("Authentication required"),
          "404": errorResponse("Student not found"),
          "409": errorResponse("Email already exists"),
        },
      },
      delete: {
        tags: ["Students"],
        summary: "Delete a student (requires auth)",
        security: protectedSecurity,
        responses: {
          "204": { description: "Student deleted" },
          "401": errorResponse("Authentication required"),
          "404": errorResponse("Student not found"),
        },
      },
    },
    "/api/billing/config": {
      get: {
        tags: ["Billing"],
        summary: "Get public billing configuration",
        responses: {
          "200": jsonResponse(
            "Stripe configuration status and free tier limits",
            successEnvelope(ref("BillingConfigResponse")),
          ),
        },
      },
    },
    "/api/billing/checkout": {
      post: {
        tags: ["Billing"],
        summary: "Create a Stripe Checkout session to upgrade to Pro (requires auth)",
        security: protectedSecurity,
        responses: {
          "200": jsonResponse(
            "Checkout URL when Stripe is configured, or local test instructions when keys are unset",
            successEnvelope(ref("CheckoutSessionResponse")),
          ),
          "400": errorResponse("Already on the Pro plan"),
          "401": errorResponse("Authentication required"),
        },
      },
    },
    "/api/billing/portal": {
      post: {
        tags: ["Billing"],
        summary: "Create a Stripe Customer Portal session to manage/cancel subscription",
        security: protectedSecurity,
        responses: {
          "200": jsonResponse(
            "Customer Portal URL",
            successEnvelope(ref("BillingPortalResponse")),
          ),
          "400": errorResponse("No Stripe billing profile yet"),
          "401": errorResponse("Authentication required"),
          "503": errorResponse("Stripe not configured"),
        },
      },
    },
    "/api/billing/webhook": {
      post: {
        tags: ["Billing"],
        summary: "Stripe webhook receiver (HMAC-SHA256 signature + replay protection verified)",
        description:
          "Raw JSON body verified against the Stripe-Signature header. Handles checkout.session.completed, customer.subscription.created/updated/deleted, and invoice.payment_failed. Events are deduplicated and ordered by creation timestamp.",
        parameters: [
          {
            name: "Stripe-Signature",
            in: "header",
            required: true,
            description: "Stripe webhook signature header (`t=<timestamp>,v1=<hmac-sha256>`)",
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object" } } },
        },
        responses: {
          "200": jsonResponse(
            "Event received",
            {
              type: "object",
              properties: {
                received: { type: "boolean", example: true },
                handled: { type: "boolean", example: true },
                detail: { type: "string" },
              },
            },
          ),
          "400": errorResponse("Invalid or expired signature"),
        },
      },
    },
    "/api/notes": {
      get: {
        tags: ["Notes"],
        summary: "List your notes and current plan usage (requires auth)",
        security: protectedSecurity,
        responses: {
          "200": jsonResponse(
            "Your notes and plan quota usage",
            successEnvelope(ref("NotesListResponse")),
          ),
          "401": errorResponse("Authentication required"),
        },
      },
      post: {
        tags: ["Notes"],
        summary: "Create a note (free plan capped by FREE_NOTE_LIMIT, pro unlimited)",
        security: protectedSecurity,
        requestBody: bodyOf("CreateNoteInput"),
        responses: {
          "201": jsonResponse("Note created", successEnvelope(ref("Note"))),
          "400": errorResponse("Validation failed"),
          "401": errorResponse("Authentication required"),
          "403": errorResponse("Free plan note limit reached (upgrade to Pro)"),
        },
      },
    },
    "/api/notes/{id}": {
      delete: {
        tags: ["Notes"],
        summary: "Delete one of your notes (requires auth)",
        security: protectedSecurity,
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "204": { description: "Note deleted" },
          "401": errorResponse("Authentication required"),
          "404": errorResponse("Note not found"),
        },
      },
    },
    "/api/notes/export": {
      get: {
        tags: ["Notes"],
        summary: "Export all of your notes to CSV (Pro plan only)",
        description: "Protected by requirePlan('pro') — free users receive HTTP 403 until upgraded via Stripe.",
        security: protectedSecurity,
        responses: {
          "200": {
            description: "UTF-8 CSV file download",
            content: { "text/csv": { schema: { type: "string" } } },
          },
          "401": errorResponse("Authentication required"),
          "403": errorResponse("Pro plan required"),
        },
      },
    },
  },
  components: {
    securitySchemes: {
      cookieAuth: {
        type: "apiKey",
        in: "cookie",
        name: authConfig.cookieName,
        description: "HttpOnly session cookie automatically set by login/register",
      },
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "opaque",
        description: "Paste the 'token' returned from POST /api/auth/login or /api/auth/register",
      },
    },
    schemas: {
      Student: {
        type: "object",
        required: ["id", "name", "email", "age", "major", "createdAt", "updatedAt"],
        properties: {
          id: { type: "integer", example: 1 },
          name: { type: "string", example: "Alice Johnson" },
          email: { type: "string", format: "email", example: "alice.johnson@example.com" },
          age: { type: "integer", minimum: 1, maximum: 120, example: 20 },
          major: { type: "string", example: "Computer Science" },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      CreateStudentInput: {
        type: "object",
        required: ["name", "email", "age", "major"],
        properties: {
          name: { type: "string", minLength: 2, maxLength: 100, example: "Jane Doe" },
          email: { type: "string", format: "email", example: "jane@example.com" },
          age: { type: "integer", minimum: 1, maximum: 120, example: 21 },
          major: { type: "string", minLength: 2, maxLength: 100, example: "Computer Science" },
        },
      },
      UpdateStudentInput: {
        type: "object",
        minProperties: 1,
        properties: {
          name: { type: "string", minLength: 2, maxLength: 100 },
          email: { type: "string", format: "email" },
          age: { type: "integer", minimum: 1, maximum: 120 },
          major: { type: "string", minLength: 2, maxLength: 100 },
        },
      },
      PublicUser: {
        type: "object",
        required: ["id", "name", "email", "role", "plan", "emailVerified", "createdAt", "updatedAt"],
        properties: {
          id: { type: "string", format: "uuid", example: userExample.id },
          name: { type: "string", example: "Jane Doe" },
          email: { type: "string", format: "email", example: "jane@example.com" },
          role: { type: "string", enum: ["user", "admin"] },
          plan: { type: "string", enum: ["free", "pro"], description: "Subscription tier for monetization" },
          emailVerified: { type: "boolean" },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      SessionInfo: {
        type: "object",
        required: ["id", "createdAt", "expiresAt", "lastUsedAt", "current"],
        properties: {
          id: { type: "string", format: "uuid" },
          createdAt: { type: "string", format: "date-time" },
          expiresAt: { type: "string", format: "date-time" },
          lastUsedAt: { type: "string", format: "date-time" },
          userAgent: { type: "string", example: "Mozilla/5.0 Chrome/131" },
          ip: { type: "string", example: "127.0.0.1" },
          current: { type: "boolean", description: "True when this session belongs to the current request" },
        },
      },
      AuthResult: {
        type: "object",
        required: ["user", "session", "token"],
        properties: {
          user: ref("PublicUser"),
          session: ref("SessionInfo"),
          token: {
            type: "string",
            description: "Opaque session token for Authorization: Bearer (never store in localStorage; browser uses HttpOnly cookie)",
          },
          devVerificationToken: {
            type: "string",
            description: "Only present outside production for frictionless local testing",
          },
        },
      },
      MeResponse: {
        type: "object",
        required: ["user", "session"],
        properties: {
          user: ref("PublicUser"),
          session: ref("SessionInfo"),
        },
      },
      RegisterRequest: {
        type: "object",
        required: ["name", "email", "password"],
        properties: {
          name: { type: "string", minLength: 2, maxLength: 80, example: "Jane Doe" },
          email: { type: "string", format: "email", example: "jane@example.com" },
          password: {
            type: "string",
            format: "password",
            minLength: 10,
            maxLength: 128,
            description: "Min 10 chars, at least 1 letter and 1 number, not a common password",
            example: "SuperSecret123!",
          },
        },
      },
      LoginRequest: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email", example: "admin@fastnextjs.dev" },
          password: { type: "string", format: "password", example: "Admin12345!" },
          rememberMe: { type: "boolean", default: false, description: "Extend session from 7 days to 30 days" },
        },
      },
      UpdateProfileRequest: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string", minLength: 2, maxLength: 80, example: "Jane Updated" },
        },
      },
      ChangePasswordRequest: {
        type: "object",
        required: ["currentPassword", "newPassword"],
        properties: {
          currentPassword: { type: "string", format: "password" },
          newPassword: { type: "string", format: "password", minLength: 10 },
        },
      },
      ForgotPasswordRequest: {
        type: "object",
        required: ["email"],
        properties: {
          email: { type: "string", format: "email" },
        },
      },
      ResetPasswordRequest: {
        type: "object",
        required: ["token", "password"],
        properties: {
          token: { type: "string" },
          password: { type: "string", format: "password", minLength: 10 },
        },
      },
      VerifyEmailRequest: {
        type: "object",
        required: ["token"],
        properties: {
          token: { type: "string" },
        },
      },
      AdminUpdateUserRequest: {
        type: "object",
        minProperties: 1,
        properties: {
          role: { type: "string", enum: ["user", "admin"] },
          plan: { type: "string", enum: ["free", "pro"] },
        },
      },
      UsersListResponse: {
        type: "object",
        required: ["users", "total"],
        properties: {
          users: { type: "array", items: ref("PublicUser") },
          total: { type: "integer" },
        },
      },
      MessageResponse: {
        type: "object",
        required: ["message"],
        properties: { message: { type: "string" } },
      },
      MessageWithTokenResponse: {
        type: "object",
        required: ["message", "token"],
        properties: {
          message: { type: "string" },
          token: { type: "string", description: "Rotated session token" },
        },
      },
      ForgotPasswordResponse: {
        type: "object",
        required: ["message"],
        properties: {
          message: { type: "string" },
          devResetToken: { type: "string", description: "Present only outside production" },
        },
      },
      ApiFieldError: {
        type: "object",
        required: ["field", "message"],
        properties: {
          field: { type: "string", example: "email" },
          message: { type: "string", example: "A valid email address is required" },
        },
      },
      Note: {
        type: "object",
        required: ["id", "title", "content", "createdAt", "updatedAt"],
        properties: {
          id: { type: "string" },
          title: { type: "string", example: "Launch checklist" },
          content: { type: "string", example: "Ship Stripe webhook integration" },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      CreateNoteInput: {
        type: "object",
        required: ["title"],
        properties: {
          title: { type: "string", minLength: 1, maxLength: 120, example: "Launch checklist" },
          content: { type: "string", maxLength: 10000, example: "Ship Stripe webhook integration" },
        },
      },
      NoteUsage: {
        type: "object",
        required: ["used", "limit", "plan", "canCreate", "canExport"],
        properties: {
          used: { type: "integer", example: 2 },
          limit: { type: "integer", nullable: true, example: 3 },
          plan: { type: "string", enum: ["free", "pro"] },
          canCreate: { type: "boolean" },
          canExport: { type: "boolean" },
        },
      },
      NotesListResponse: {
        type: "object",
        required: ["notes", "usage"],
        properties: {
          notes: { type: "array", items: ref("Note") },
          usage: ref("NoteUsage"),
        },
      },
      BillingConfigResponse: {
        type: "object",
        required: ["configured", "publishableKey", "proPriceLabel", "freeNoteLimit"],
        properties: {
          configured: { type: "boolean" },
          publishableKey: { type: "string", nullable: true },
          proPriceLabel: { type: "string", example: "$19/month" },
          freeNoteLimit: { type: "integer", example: 3 },
        },
      },
      CheckoutSessionResponse: {
        type: "object",
        required: ["url", "configured"],
        properties: {
          url: { type: "string", nullable: true },
          configured: { type: "boolean" },
          message: { type: "string" },
        },
      },
      BillingPortalResponse: {
        type: "object",
        required: ["url"],
        properties: {
          url: { type: "string", example: "https://billing.stripe.com/p/session/test_123" },
        },
      },
      ApiFailure: {
        type: "object",
        required: ["success", "message"],
        properties: {
          success: { type: "boolean", enum: [false] },
          message: { type: "string", example: "Validation failed" },
          errors: {
            type: "array",
            items: ref("ApiFieldError"),
          },
          retryAfter: { type: "integer", description: "Present on HTTP 429 responses (seconds)" },
        },
      },
      HealthStatus: {
        type: "object",
        required: ["status", "message", "uptime", "timestamp"],
        properties: {
          status: { type: "string", enum: ["ok"] },
          message: { type: "string" },
          uptime: { type: "number" },
          timestamp: { type: "string", format: "date-time" },
        },
      },
    },
  },
} as const;
