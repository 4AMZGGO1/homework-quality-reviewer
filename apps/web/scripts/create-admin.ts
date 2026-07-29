import { createInterface } from "node:readline/promises";

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function promptText(label: string): Promise<string> {
  const reader = createInterface({ input: process.stdin, output: process.stdout });
  const value = await reader.question(label);
  reader.close();
  return value.trim();
}

async function promptHidden(label: string): Promise<string> {
  if (!process.stdin.isTTY || !process.stdin.setRawMode) {
    throw new Error("非交互环境请通过 ADMIN_INITIAL_PASSWORD 提供初始密码");
  }
  process.stdout.write(label);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding("utf8");
  return new Promise((resolve, reject) => {
    let value = "";
    const onData = (character: string) => {
      if (character === "\u0003") {
        cleanup();
        reject(new Error("操作已取消"));
        return;
      }
      if (character === "\r" || character === "\n") {
        cleanup();
        process.stdout.write("\n");
        resolve(value);
        return;
      }
      if (character === "\u007f") {
        value = value.slice(0, -1);
        return;
      }
      value += character;
    };
    const cleanup = () => {
      process.stdin.off("data", onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
    };
    process.stdin.on("data", onData);
  });
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  if (!process.env.BETTER_AUTH_SECRET) throw new Error("BETTER_AUTH_SECRET is required");
  const email = argument("email") ?? (await promptText("管理员邮箱："));
  const name = argument("name") ?? (await promptText("管理员姓名："));
  const password =
    process.env.ADMIN_INITIAL_PASSWORD ?? (await promptHidden("初始密码（至少 12 位，不回显）："));
  if (password.length < 12) throw new Error("初始密码至少 12 位");

  process.env.ALLOW_BOOTSTRAP_SIGNUP = "true";
  const [{ auth }, { db, eq, pool, user }] = await Promise.all([
    import("../src/lib/auth"),
    import("@homework/db"),
  ]);
  try {
    const existing = await db.select().from(user).where(eq(user.email, email)).limit(1);
    if (existing.length > 0) throw new Error("该邮箱已存在");
    const created = await auth.api.signUpEmail({
      body: { email, name, password },
    });
    await db
      .update(user)
      .set({ role: "admin", mustChangePassword: false, emailVerified: true })
      .where(eq(user.id, created.user.id));
    console.log(`管理员已创建：${email}`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
