import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { Server } from "node:http";
import type {
  ApiFailure,
  ApiSuccess,
  HealthStatus,
  Student,
} from "../../shared/types/index";
import { app } from "../src/app";
import { resetStudents } from "../src/modules/students/students.service";

let server: Server;
let baseUrl = "";

beforeAll(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => {
    server.once("listening", () => resolve());
  });
  const address = server.address();
  if (address && typeof address === "object") {
    baseUrl = `http://127.0.0.1:${address.port}`;
  }
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

beforeEach(() => {
  resetStudents();
});

describe("health & meta routes", () => {
  it("returns health status", async () => {
    const res = await fetch(`${baseUrl}/health`);
    const body = (await res.json()) as ApiSuccess<HealthStatus>;
    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.status).toBe("ok");
  });

  it("returns 404 with a typed error body for unknown routes", async () => {
    const res = await fetch(`${baseUrl}/api/unknown`);
    const body = (await res.json()) as ApiFailure;
    expect(res.status).toBe(404);
    expect(body.success).toBe(false);
  });
});

describe("students CRUD", () => {
  it("lists seeded students", async () => {
    const res = await fetch(`${baseUrl}/api/students`);
    const body = (await res.json()) as ApiSuccess<Student[]>;
    expect(res.status).toBe(200);
    expect(body.data.length).toBe(4);
    expect(body.data[0]?.name).toBe("Alice Johnson");
  });

  it("filters students with the search query", async () => {
    const res = await fetch(`${baseUrl}/api/students?search=physics`);
    const body = (await res.json()) as ApiSuccess<Student[]>;
    expect(res.status).toBe(200);
    expect(body.data.length).toBe(1);
    expect(body.data[0]?.name).toBe("Diana Lee");
  });

  it("gets a single student by id", async () => {
    const res = await fetch(`${baseUrl}/api/students/1`);
    const body = (await res.json()) as ApiSuccess<Student>;
    expect(res.status).toBe(200);
    expect(body.data.id).toBe(1);
  });

  it("returns 404 for a missing student or invalid id", async () => {
    const missing = await fetch(`${baseUrl}/api/students/999`);
    expect(missing.status).toBe(404);

    const invalid = await fetch(`${baseUrl}/api/students/abc`);
    expect(invalid.status).toBe(400);
  });

  it("creates a student and rejects duplicate emails", async () => {
    const payload = {
      name: "Eve Adams",
      email: "Eve@Example.com",
      age: 23,
      major: "Biology",
    };
    const res = await fetch(`${baseUrl}/api/students`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await res.json()) as ApiSuccess<Student>;
    expect(res.status).toBe(201);
    expect(body.data.email).toBe("eve@example.com");
    expect(body.data.id).toBe(5);

    const duplicate = await fetch(`${baseUrl}/api/students`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    expect(duplicate.status).toBe(409);
  });

  it("validates create and update payloads with field errors", async () => {
    const invalid = await fetch(`${baseUrl}/api/students`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "A", email: "not-an-email", age: -1, major: "" }),
    });
    const errorBody = (await invalid.json()) as ApiFailure;
    expect(invalid.status).toBe(400);
    expect(errorBody.success).toBe(false);
    expect(errorBody.errors?.length).toBeGreaterThan(0);

    const emptyPatch = await fetch(`${baseUrl}/api/students/1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(emptyPatch.status).toBe(400);
  });

  it("updates and deletes a student", async () => {
    const patch = await fetch(`${baseUrl}/api/students/2`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ major: "Computer Engineering" }),
    });
    const patchBody = (await patch.json()) as ApiSuccess<Student>;
    expect(patch.status).toBe(200);
    expect(patchBody.data.major).toBe("Computer Engineering");
    expect(patchBody.data.name).toBe("Bob Smith");

    const del = await fetch(`${baseUrl}/api/students/2`, { method: "DELETE" });
    expect(del.status).toBe(204);

    const after = await fetch(`${baseUrl}/api/students/2`);
    expect(after.status).toBe(404);
  });
});
