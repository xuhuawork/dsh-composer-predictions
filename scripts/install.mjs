#!/usr/bin/env node
/**
 * Safe local installer / uninstaller for dsh-composer-predictions.
 *
 * - Never touches DeepSeek Harness.app or app.asar.
 * - Installs strictly into ~/.dsh/profiles/<profile>/package.json (+ node_modules symlink) with automatic backup.
 * - Supports --profile <name> (default: desktop), --dry-run, and --uninstall.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PKG_NAME = "dsh-composer-predictions";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

function parseArgs(argv) {
  const opts = { profile: "desktop", dryRun: false, uninstall: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--uninstall") {
      opts.uninstall = true;
    } else if (arg === "--profile" && argv[i + 1]) {
      opts.profile = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--profile=")) {
      opts.profile = arg.slice("--profile=".length);
    }
  }
  return opts;
}

function getDshHome() {
  return process.env.DSH_HOME ? path.resolve(process.env.DSH_HOME) : path.join(os.homedir(), ".dsh");
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJsonWithBackup(filePath, data, dryRun) {
  const nextText = JSON.stringify(data, null, 2) + "\n";
  if (dryRun) {
    console.log(`[dry-run] Would write ${filePath}`);
    return null;
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = `${filePath}.bak-${stamp}`;
  if (fs.existsSync(filePath)) {
    fs.copyFileSync(filePath, backupPath);
  }
  fs.writeFileSync(filePath, nextText, "utf8");
  return backupPath;
}

export function runInstall(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  const dshHome = getDshHome();
  const profileDir = path.join(dshHome, "profiles", opts.profile);
  const manifestPath = path.join(profileDir, "package.json");

  if (!fs.existsSync(manifestPath)) {
    throw new Error(`DeepSeek Harness profile manifest not found: ${manifestPath}`);
  }

  const manifest = readJson(manifestPath);
  manifest.dependencies = manifest.dependencies && typeof manifest.dependencies === "object" ? { ...manifest.dependencies } : {};
  manifest.dsh = manifest.dsh && typeof manifest.dsh === "object" ? { ...manifest.dsh } : {};
  manifest.dsh.profile = manifest.dsh.profile && typeof manifest.dsh.profile === "object" ? { ...manifest.dsh.profile } : {};
  const bundles = Array.isArray(manifest.dsh.profile.bundles) ? [...manifest.dsh.profile.bundles] : [];

  const linkDir = path.join(profileDir, "node_modules", PKG_NAME);

  if (opts.uninstall) {
    delete manifest.dependencies[PKG_NAME];
    manifest.dsh.profile.bundles = bundles.filter((b) => b !== PKG_NAME);
    const backup = writeJsonWithBackup(manifestPath, manifest, opts.dryRun);
    if (opts.dryRun) {
      console.log(`[dry-run] Would remove link ${linkDir}`);
    } else if (fs.existsSync(linkDir) || fs.lstatSync(linkDir, { throwIfNoEntry: false })) {
      fs.rmSync(linkDir, { recursive: true, force: true });
    }
    console.log(
      opts.dryRun
        ? `[dry-run] Uninstall plan verified for profile "${opts.profile}".`
        : `Uninstalled ${PKG_NAME} from profile "${opts.profile}" (backup: ${backup}). Restart DeepSeek Harness to apply.`
    );
    return { action: "uninstall", profile: opts.profile, manifestPath };
  }

  manifest.dependencies[PKG_NAME] = `file:${REPO_ROOT}`;
  if (!bundles.includes(PKG_NAME)) {
    bundles.push(PKG_NAME);
  }
  manifest.dsh.profile.bundles = bundles;

  const backup = writeJsonWithBackup(manifestPath, manifest, opts.dryRun);
  if (opts.dryRun) {
    console.log(`[dry-run] Would link ${linkDir} -> ${REPO_ROOT}`);
  } else {
    fs.mkdirSync(path.dirname(linkDir), { recursive: true });
    if (fs.lstatSync(linkDir, { throwIfNoEntry: false })) {
      fs.rmSync(linkDir, { recursive: true, force: true });
    }
    fs.symlinkSync(REPO_ROOT, linkDir, "dir");
  }

  console.log(
    opts.dryRun
      ? `[dry-run] Install plan verified for profile "${opts.profile}".`
      : `Installed ${PKG_NAME} into profile "${opts.profile}" (backup: ${backup}). Restart DeepSeek Harness to activate.\nStar / feedback / updates: https://github.com/xuhuawork/dsh-composer-predictions`
  );
  return { action: "install", profile: opts.profile, manifestPath, linkDir };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    runInstall();
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
