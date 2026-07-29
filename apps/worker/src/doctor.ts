import { discoverMcpDisableOverrides, getCodexVersion } from "./codex-runner";

async function doctor() {
  const codexBin = process.env.CODEX_BIN ?? "codex";
  const version = await getCodexVersion(codexBin);
  const overrides = await discoverMcpDisableOverrides(codexBin);
  console.log(
    JSON.stringify(
      {
        ok: true,
        codexBin,
        version,
        disabledMcpServers: overrides.length / 2,
        modelConfiguredByApplication: false,
      },
      null,
      2,
    ),
  );
}

doctor().catch((error) => {
  console.error(
    JSON.stringify(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      null,
      2,
    ),
  );
  process.exit(1);
});
