import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runInstall } from "../scripts/install.mjs";

test("installer supports dry-run, install with backup, and clean uninstall in isolated DSH_HOME", () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-cp-test-"));
  const profileDir = path.join(tmpRoot, "profiles", "web");
  fs.mkdirSync(profileDir, { recursive: true });
  const manifestPath = path.join(profileDir, "package.json");
  const initialManifest = {
    name: "dsh-profile-web",
    private: true,
    dependencies: {},
    dsh: { profile: { bundles: ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app"] } },
  };
  fs.writeFileSync(manifestPath, JSON.stringify(initialManifest, null, 2) + "\n", "utf8");

  const prevDshHome = process.env.DSH_HOME;
  process.env.DSH_HOME = tmpRoot;
  try {
    // 1. Dry-run leaves manifest untouched
    runInstall(["--profile", "web", "--dry-run"]);
    assert.deepEqual(JSON.parse(fs.readFileSync(manifestPath, "utf8")), initialManifest);
    assert.equal(fs.existsSync(path.join(profileDir, "node_modules", "dsh-composer-predictions")), false);

    // 2. Install adds bundle, dependency, symlink, and backup
    runInstall(["--profile", "web"]);
    const afterInstall = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    assert.ok(afterInstall.dsh.profile.bundles.includes("dsh-composer-predictions"));
    assert.ok(afterInstall.dependencies["dsh-composer-predictions"].startsWith("file:"));
    assert.equal(fs.lstatSync(path.join(profileDir, "node_modules", "dsh-composer-predictions")).isSymbolicLink(), true);
    const backups = fs.readdirSync(profileDir).filter((f) => f.startsWith("package.json.bak-"));
    assert.ok(backups.length >= 1);

    // 3. Uninstall removes bundle, dependency, and symlink cleanly
    runInstall(["--profile", "web", "--uninstall"]);
    const afterUninstall = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    assert.ok(!afterUninstall.dsh.profile.bundles.includes("dsh-composer-predictions"));
    assert.equal(afterUninstall.dependencies["dsh-composer-predictions"], undefined);
    assert.equal(fs.existsSync(path.join(profileDir, "node_modules", "dsh-composer-predictions")), false);
  } finally {
    if (prevDshHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = prevDshHome;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
