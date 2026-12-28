import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import type { Server } from "node:http";
import { app } from "../src/app";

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

describe("interactive API documentation", () => {
  it("serves a valid OpenAPI specification with documented student paths", async () => {
    const res = await fetch(`${baseUrl}/openapi.json`);
    const spec = (await res.json()) as {
      openapi: string;
      paths: Record<string, unknown>;
      components: { schemas: Record<string, unknown> };
    };
    expect(res.status).toBe(200);
    expect(spec.openapi).toBe("3.0.3");
    expect(spec.paths["/api/students"]).toBeDefined();
    expect(spec.paths["/api/students/{id}"]).toBeDefined();
    expect(spec.components.schemas.Student).toBeDefined();
  });

  it("serves Swagger UI HTML and static assets", async () => {
    const page = await fetch(`${baseUrl}/docs`);
    const html = await page.text();
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toContain("text/html");
    expect(html).toContain("SwaggerUIBundle");
    expect(html).toContain("/openapi.json");

    const css = await fetch(`${baseUrl}/docs-assets/swagger-ui.css`);
    expect(css.status).toBe(200);
    expect(css.headers.get("content-type")).toContain("text/css");

    const redirect = await fetch(`${baseUrl}/api-docs`, { redirect: "manual" });
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get("location")).toBe("/docs");
  });
});
