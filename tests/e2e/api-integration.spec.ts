import { test, expect } from "@playwright/test";

/**
 * E2E 集成测试 — API 中间件验证
 *
 * 验证 withRateLimit / withApiErrorHandler 是否真正挂载在路由上。
 * 这些测试解决了 R2 审计中发现的关键问题：
 * 中间件实现了但是否在运行时真正生效？
 */

test.describe("API Middleware Integration", () => {
  // ---- Rate Limiter 集成验证 ----

  test("AI routes return 429 after exceeding rate limit", async ({
    request,
  }) => {
    // withRateLimit 默认配置：30 requests / 60s
    // 连续发送 31 次请求，第 31 次应返回 429
    const endpoint = "/api/ai/copilot";
    const payload = {
      paragraphText:
        "该系统需要每秒处理一百万请求。我们决定使用单线程架构，同时不使用任何缓存。",
      contextBefore: "",
      contextAfter: "",
    };

    let got429 = false;
    for (let i = 0; i < 35; i++) {
      const res = await request.post(endpoint, { data: payload });
      if (res.status() === 429) {
        got429 = true;
        const body = await res.json();
        expect(body.error).toContain("Too many requests");
        expect(body.details?.code).toBe("RATE_LIMITED");
        expect(body.details?.retryAfterMs).toBeGreaterThan(0);
        break;
      }
    }
    expect(got429).toBe(true);
  });

  test("non-AI routes do NOT have rate limiting", async ({ request }) => {
    // /api/documents 和 /api/settings 只包裹了 withApiErrorHandler，
    // 不应返回 429
    for (let i = 0; i < 35; i++) {
      const res = await request.get("/api/settings");
      expect(res.status()).not.toBe(429);
    }
  });

  // ---- Error Handler 集成验证 ----

  test("error handler sanitizes internal errors (does not leak stack traces)", async ({
    request,
  }) => {
    // 发送畸形请求触发服务端错误
    const res = await request.post("/api/ai/copilot", {
      data: "not-json",
      headers: { "Content-Type": "application/json" },
    });
    // 不应在响应中看到文件路径、堆栈跟踪等内部信息
    const text = await res.text();
    expect(text).not.toContain("node_modules");
    expect(text).not.toContain("at Object");
    expect(text).not.toContain(".ts:");
    expect(text).not.toContain("ENOENT");
  });
});

test.describe("Document CRUD Integration", () => {
  test("POST /api/documents creates a document", async ({ request }) => {
    const res = await request.post("/api/documents", {
      data: {
        title: "E2E Test Doc",
        content: "# Hello\n\nThis is an E2E test document.",
        tags: "test,e2e",
      },
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.document).toBeDefined();
    expect(body.document.id).toBeDefined();
  });

  test("GET /api/documents lists documents", async ({ request }) => {
    const res = await request.get("/api/documents?limit=10&offset=0");
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.documents).toBeDefined();
    expect(Array.isArray(body.documents)).toBe(true);
  });

  test("GET /api/documents?latest=true returns latest document", async ({
    request,
  }) => {
    const res = await request.get("/api/documents?latest=true");
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    // document can be null if empty DB, but key must exist
    expect("document" in body).toBe(true);
  });

  test("GET /api/documents/:id retrieves a specific document", async ({
    request,
  }) => {
    // First create one so we know it exists
    const create = await request.post("/api/documents", {
      data: { title: "Fetch Test", content: "content", tags: "" },
    });
    const { document } = await create.json();

    const res = await request.get(`/api/documents/${document.id}`);
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.document.title).toBe("Fetch Test");
  });

  test("PUT /api/documents/:id updates a document", async ({ request }) => {
    const create = await request.post("/api/documents", {
      data: { title: "Update Test", content: "old", tags: "" },
    });
    const { document } = await create.json();

    const res = await request.put(`/api/documents/${document.id}`, {
      data: { title: "Updated Title", content: "new content", tags: "updated" },
    });
    expect(res.ok()).toBeTruthy();

    // Verify update
    const get = await request.get(`/api/documents/${document.id}`);
    const body = await get.json();
    expect(body.document.title).toBe("Updated Title");
  });

  test("DELETE /api/documents/:id deletes a document", async ({ request }) => {
    const create = await request.post("/api/documents", {
      data: { title: "Delete Me", content: "bye", tags: "" },
    });
    const { document } = await create.json();

    const res = await request.delete(`/api/documents/${document.id}`);
    expect(res.ok()).toBeTruthy();
  });
});

test.describe("Settings Security", () => {
  test("GET /api/settings returns settings object", async ({ request }) => {
    const res = await request.get("/api/settings");
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.settings).toBeDefined();
    expect(typeof body.settings).toBe("object");
  });

  test("PUT /api/settings rejects non-whitelisted keys", async ({
    request,
  }) => {
    const res = await request.put("/api/settings", {
      data: {
        settings: {
          evil_key: "hacker_value",
          __proto__: "polluted",
        },
      },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("Invalid setting keys");
  });

  test("PUT /api/settings accepts whitelisted keys", async ({ request }) => {
    const res = await request.put("/api/settings", {
      data: {
        settings: {
          theme: "dark",
          language: "zh-CN",
        },
      },
    });
    expect(res.ok()).toBeTruthy();

    // Verify persistence
    const get = await request.get("/api/settings");
    const body = await get.json();
    expect(body.settings.theme).toBe("dark");
    expect(body.settings.language).toBe("zh-CN");
  });

  test("PUT /api/settings rejects invalid body", async ({ request }) => {
    const res = await request.put("/api/settings", {
      data: { settings: "not-an-object" },
    });
    expect(res.status()).toBe(400);
  });
});

test.describe("Security Boundary Tests", () => {
  test("document title with XSS payload is stored as-is (no script execution)", async ({
    request,
  }) => {
    const xssPayload = '<script>alert("xss")</script>';
    const res = await request.post("/api/documents", {
      data: { title: xssPayload, content: "safe content", tags: "" },
    });
    expect(res.status()).toBe(201);
    const { document } = await res.json();

    // Retrieve and verify stored as plain text
    const get = await request.get(`/api/documents/${document.id}`);
    const body = await get.json();
    // The title should be stored literally, React will escape it on render
    expect(body.document.title).toBe(xssPayload);
  });

  test("SQL injection in search parameter does not crash", async ({
    request,
  }) => {
    const res = await request.get(
      `/api/documents?search=${encodeURIComponent("'; DROP TABLE documents; --")}`
    );
    // Should return a normal response, not a 500
    expect(res.status()).not.toBe(500);
    const body = await res.json();
    expect(body.documents).toBeDefined();
  });

  test("invalid document ID returns 404 not 500", async ({ request }) => {
    const res = await request.get(
      "/api/documents/nonexistent-id-12345"
    );
    // Should be 404 (not found) or 400 (bad request), never 500
    expect([400, 404]).toContain(res.status());
  });

  test("extremely large request body is handled gracefully", async ({
    request,
  }) => {
    const hugeContent = "x".repeat(10 * 1024 * 1024); // 10MB
    const res = await request.post("/api/documents", {
      data: { title: "Huge", content: hugeContent, tags: "" },
    });
    // Should either succeed or return a client error, not crash
    expect(res.status()).toBeLessThan(500);
  });
});

test.describe("Document History & Snapshot", () => {
  test("snapshot and history roundtrip", async ({ request }) => {
    // Create a document
    const create = await request.post("/api/documents", {
      data: { title: "History Test", content: "version 1", tags: "" },
    });
    const { document } = await create.json();

    // Create a snapshot
    const snap = await request.post(
      `/api/documents/${document.id}/snapshot`
    );
    expect(snap.ok()).toBeTruthy();

    // Update content
    await request.put(`/api/documents/${document.id}`, {
      data: { title: "History Test", content: "version 2", tags: "" },
    });

    // Get history
    const history = await request.get(
      `/api/documents/${document.id}/history`
    );
    expect(history.ok()).toBeTruthy();
    const histBody = await history.json();
    expect(Array.isArray(histBody.snapshots || histBody.history)).toBe(true);
  });
});
