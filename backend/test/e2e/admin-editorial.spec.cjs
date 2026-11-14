const { test, expect } = require("../../../frontend/node_modules/@playwright/test");
const fs = require("node:fs");

test.use({ baseURL: process.env.EDITORIAL_ADMIN_TEST_URL || "http://127.0.0.1:3004", trace: "off" });
test.skip(!process.env.EDITORIAL_TEST_LOGIN_FILE, "需要隔离库管理员的本地凭据文件");

let headers;
test.beforeEach(async ({ page, request }) => {
  const credentials = JSON.parse(fs.readFileSync(process.env.EDITORIAL_TEST_LOGIN_FILE, "utf8"));
  const response = await request.post("/api/auth/login", { data: credentials });
  expect(response.status()).toBe(200);
  const auth = await response.json();
  expect(auth.user.is_admin).toBe(true);
  headers = { Authorization: `Bearer ${auth.access_token}` };
  await page.addInitScript((value) => {
    localStorage.setItem("crescentlab-access-token", value.access_token);
    localStorage.setItem("crescentlab-refresh-token", value.refresh_token);
    localStorage.setItem("crescentlab-user", JSON.stringify(value.user));
  }, auth);
});

test("后台项目先创建，再在档案里保存月相、目标与退出原因", async ({ page, request }) => {
  let id;
  try {
    await page.goto("/admin/projects");
    await page.getByRole("link", { name: "新建项目", exact: true }).click();
    await page.getByLabel("名称", { exact: true }).fill("后台验收项目");
    await page.getByLabel(/^地址/).fill("admin-check");
    await page.getByLabel("月相", { exact: true }).selectOption("waning");
    const created = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/admin/projects" && response.request().method() === "POST");
    await page.getByRole("button", { name: "创建并进入档案" }).click();
    const createdResponse = await created;
    expect(createdResponse.status()).toBe(201);
    id = (await createdResponse.json()).id;
    await page.getByLabel("目标", { exact: true }).fill("验证持久化");
    await page.getByLabel("边界", { exact: true }).fill("不扩大范围");
    await page.getByLabel("退出类型", { exact: true }).selectOption("abandoned");
    await page.getByLabel("退出原因", { exact: true }).fill("隔离环境验证完成");
    const saved = page.waitForResponse((response) => new URL(response.url()).pathname === `/api/admin/projects/${id}` && response.request().method() === "POST");
    await page.getByRole("button", { name: "保存档案", exact: true }).click();
    expect((await saved).status()).toBe(200);
    const detail = await (await request.get(`/api/admin/projects/${id}`, { headers })).json();
    expect(detail).toMatchObject({ phase: "waning", goal: "验证持久化", boundary: "不扩大范围", closure_kind: "abandoned", closure_reason: "隔离环境验证完成", status: "draft" });
    expect(detail).not.toHaveProperty("current_work");
  } finally {
    if (id) await request.post(`/api/admin/projects/${id}/delete`, { headers });
  }
});

test("后台文章关联、标题强调与修订保存", async ({ page, request }) => {
  let id;
  try {
    await page.goto("/admin/postManagement/new");
    await page.getByLabel("标题", { exact: true }).fill("后台验收：公开修订");
    await page.getByRole("combobox", { name: "关联项目", exact: true }).selectOption("2");
    await page.getByLabel("标题划重点", { exact: true }).fill("公开修订");
    await page.getByRole("button", { name: "添加修订记录" }).click();
    await page.getByLabel("修订日期 1", { exact: true }).fill("2026-10-21");
    await page.getByLabel("修订说明 1", { exact: true }).fill("补充验收结论");
    const saved = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/admin/articles" && response.request().method() === "POST");
    await page.getByRole("button", { name: "保存草稿", exact: true }).click();
    const response = await saved;
    expect(response.status()).toBe(201);
    const article = await response.json();
    id = article.id;
    const detail = await (await request.get(`/api/admin/articles/detail?id=${id}`, { headers })).json();
    expect(detail).toMatchObject({ project_id: 2, title_emphasis: "公开修订", revisions: [{ date: "2026-10-21", summary: "补充验收结论" }] });
  } finally {
    if (id) await request.post("/api/admin/articles/delete", { headers, data: { id } });
  }
});

test("后台札记提供真实项目关联选项", async ({ page }) => {
  await page.goto("/admin/notes/new");
  const field = page.getByRole("combobox", { name: "项目", exact: true });
  await expect(field.locator('option[value="2"]')).toHaveText("验收项目 2");
  await field.selectOption("2");
  await expect(field).toHaveValue("2");
});

test("项目过程：在项目内记录带日期的进展，并列出关联长文", async ({ page, request }) => {
  let id;
  try {
    await page.goto("/admin/projects/2/process");
    await expect(page.getByRole("main")).toContainText("验收长文");
    await page.getByLabel("标题", { exact: true }).fill("后台验收进展");
    await page.getByLabel("日期", { exact: true }).fill("2026-09-30");
    await page.getByLabel("正文", { exact: true }).fill("在项目内记录进展");
    await page.getByLabel("下一步", { exact: true }).fill("补充前台验收");
    const saved = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/admin/notes" && response.request().method() === "POST");
    await page.getByRole("button", { name: "记录进展", exact: true }).click();
    const response = await saved;
    expect(response.status()).toBe(201);
    const progress = await response.json();
    id = progress.id;
    expect(progress).toMatchObject({ project_id: 2, kind: "progress", title: "后台验收进展", next_step: "补充前台验收", status: "draft" });
    expect(progress.happened_at.slice(0, 10)).toBe("2026-09-30");
    await expect(page.getByRole("main")).toContainText("后台验收进展");
  } finally {
    if (id) await request.post(`/api/admin/notes/${id}/delete`, { headers });
  }
});

test("上传页面后，公开项目可访问，撤回后返回 404", async ({ request }) => {
  const created = await request.post("/api/admin/projects", {
    headers: { ...headers, "Content-Type": "application/json" },
    data: { name: "页面验收", slug: "page-check", phase: "live" },
  });
  expect(created.status()).toBe(201);
  const project = await created.json();
  try {
    const uploaded = await request.post(`/api/admin/projects/${project.id}/artifacts`, {
      headers,
      multipart: {
        label: "验收",
        file: { name: "index.html", mimeType: "text/html", buffer: Buffer.from("<h1>page-check</h1>") },
      },
    });
    expect(uploaded.status()).toBe(201);
    const artifact = await uploaded.json();
    expect((await request.get("/api/p/page-check/index.html")).status()).toBe(404);
    expect((await request.post(`/api/admin/projects/${project.id}/artifacts/${artifact.id}/publish`, { headers })).status()).toBe(200);
    expect((await request.post(`/api/admin/projects/${project.id}/publish`, { headers })).status()).toBe(200);
    const live = await request.get("/api/p/page-check/index.html");
    expect(live.status()).toBe(200);
    expect(await live.text()).toContain("page-check");
    expect((await request.post(`/api/admin/projects/${project.id}/unpublish`, { headers })).status()).toBe(200);
    expect((await request.get("/api/p/page-check/index.html")).status()).toBe(404);
  } finally {
    await request.post(`/api/admin/projects/${project.id}/delete`, { headers });
  }
});
