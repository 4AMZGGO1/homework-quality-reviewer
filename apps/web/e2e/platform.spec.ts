import { mkdir } from "node:fs/promises";
import path from "node:path";

import { expect, test } from "@playwright/test";
import sharp from "sharp";

const adminEmail = process.env.E2E_ADMIN_EMAIL ?? "admin-e2e@example.com";
const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? "AdminE2EPass!2026";
const temporaryPassword = "StudentTemp!2026";
const finalPassword = "StudentFinal!2026";

test("管理员配置、用户上传、权限隔离和结果查看", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const userEmail =
    process.env.E2E_USER_EMAIL ??
    `student-e2e-${Date.now().toString()}-${testInfo.retry.toString()}@example.com`;
  const fixtureDirectory = path.join(testInfo.outputDir, "fixtures");
  await mkdir(fixtureDirectory, { recursive: true });
  const imagePath = path.join(fixtureDirectory, "homework.png");
  await sharp({
    create: { width: 900, height: 1200, channels: 3, background: "#fbf6eb" },
  })
    .composite([
      {
        input: Buffer.from(`
          <svg width="900" height="1200" xmlns="http://www.w3.org/2000/svg">
            <text x="70" y="110" font-size="45">Math Homework</text>
            <text x="70" y="230" font-size="38">24 + 18 = 42</text>
            <text x="70" y="320" font-size="38">7 × 8 = 56</text>
          </svg>
        `),
      },
    ])
    .png()
    .toFile(imagePath);

  await page.goto("/login");
  await page.waitForTimeout(300);
  await page.getByLabel("邮箱").fill(adminEmail);
  await page.getByLabel("密码").fill(adminPassword);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page).toHaveURL(/\/batches$/u);

  await page.goto("/admin/rubrics");
  await page
    .getByLabel("评价提示词")
    .fill(
      "检查作业内容是否清晰可读、答案是否正确、步骤是否完整。空白、模糊或非作业图片返回不可判定。评语使用简体中文。",
    );
  await page.getByLabel("合格线").fill("60");
  await page.getByRole("button", { name: "生成并激活新版本" }).click();
  await expect(page.getByText("当前", { exact: true })).toBeVisible();

  await page.goto("/admin/users");
  await page.getByLabel("姓名").fill("端到端测试用户");
  await page.getByLabel("邮箱").fill(userEmail);
  await page.getByLabel("临时密码").fill(temporaryPassword);
  await page.getByRole("button", { name: "创建用户" }).click();
  await expect(page.getByText(userEmail, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "退出" }).click();
  await expect(page).toHaveURL(/\/login$/u);
  await page.waitForTimeout(200);
  await page.getByLabel("邮箱").fill(userEmail);
  await page.getByLabel("密码").fill(temporaryPassword);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page).toHaveURL(/\/account\/password$/u);
  await page.getByLabel("临时密码").fill(temporaryPassword);
  await page.getByLabel("新密码（至少 12 位）").fill(finalPassword);
  await page.getByLabel("确认新密码").fill(finalPassword);
  await page.getByRole("button", { name: "保存新密码" }).click();
  await expect(page).toHaveURL(/\/batches$/u);

  await page.goto("/batches/new");
  await page.locator('input[type="file"]').setInputFiles([imagePath]);
  await page.getByRole("button", { name: "上传图片" }).click();
  await expect(page.getByText("1/1 张已上传")).toBeVisible();
  await page.getByRole("button", { name: "提交 1 张并开始评价" }).click();
  await expect(page).toHaveURL(/\/batches\/[^/]+$/u);
  await expect(page.getByText("已完成", { exact: true })).toBeVisible({ timeout: 90_000 });
  await expect(page.locator(".score")).toBeVisible();
  await expect(page.getByText("合格", { exact: true })).toBeVisible();

  await page.goto("/admin/batches");
  await expect(page).toHaveURL(/\/batches$/u);

  await page.getByRole("button", { name: "退出" }).click();
  await expect(page).toHaveURL(/\/login$/u);
  await page.waitForTimeout(200);
  await page.getByLabel("邮箱").fill(adminEmail);
  await page.getByLabel("密码").fill(adminPassword);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page).toHaveURL(/\/batches$/u);
  await page.goto("/admin/batches");
  await expect(page.getByText(userEmail, { exact: false })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText(userEmail, { exact: false }).click();
  await expect(page.getByRole("heading", { name: "作业评价" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: testInfo.outputPath("mobile-result.png"),
    fullPage: true,
  });
});
