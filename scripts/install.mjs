#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const name = 'dsh-composer-predictions';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stat = file => fs.lstatSync(file, { throwIfNoEntry: false });

function parseArgs(argv) {
  const seen = new Set();
  let profile = 'desktop';
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const key = arg.startsWith('--profile=') ? '--profile' : arg;
    if (seen.has(key) || !['--profile', '--dry-run', '--uninstall'].includes(key)) {
      throw new Error(`Unknown or repeated option: ${arg}`);
    }
    seen.add(key);
    if (key === '--profile') {
      profile = arg === key ? argv[++i] : arg.slice(key.length + 1);
      if (!profile || !/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(profile) || profile.endsWith('.')) {
        throw new Error('Expected a single profile name');
      }
    }
  }
  return { profile, dryRun: seen.has('--dry-run'), uninstall: seen.has('--uninstall') };
}

function object(value) {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid profile manifest');
  return value;
}

function plan(profile, uninstall) {
  const home = path.resolve(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'));
  const profiles = path.join(home, 'profiles');
  const dir = path.join(profiles, profile);
  const modules = path.join(dir, 'node_modules');
  const linkDir = path.join(modules, name);
  const manifestPath = path.join(dir, 'package.json');
  for (const folder of [home, profiles, dir, modules]) {
    const entry = stat(folder);
    if (!entry && folder === modules) continue;
    if (!entry?.isDirectory()) throw new Error(`Expected a real directory: ${folder}`);
  }
  const file = stat(manifestPath);
  if (!file?.isFile() || file.nlink !== 1) throw new Error(`Expected a regular profile manifest: ${manifestPath}`);
  const original = fs.readFileSync(manifestPath, 'utf8');
  const manifest = object(JSON.parse(original));
  manifest.dependencies = object(manifest.dependencies);
  manifest.dsh = object(manifest.dsh);
  const settings = manifest.dsh.profile = object(manifest.dsh.profile);
  const bundles = settings.bundles === undefined ? [] : settings.bundles;
  if (!Array.isArray(bundles)) throw new Error('Invalid profile bundles');

  // Only take over a complete local installation. Never infer ownership from the basename.
  const existing = stat(linkDir);
  const registered = bundles.filter(x => x === name).length;
  let oldTarget;
  if (existing || registered || Object.hasOwn(manifest.dependencies, name)) {
    const conflict = new Error(`Unmanaged or inconsistent installation: ${linkDir}. Remove it with its original installer first.`);
    if (!existing?.isSymbolicLink() || registered !== 1) throw conflict;
    oldTarget = fs.readlinkSync(linkDir);
    if (!path.isAbsolute(oldTarget) || manifest.dependencies[name] !== `file:${oldTarget}`) throw conflict;
    const pkg = path.join(oldTarget, 'package.json');
    if (!stat(pkg)?.isFile()) throw conflict;
    const target = JSON.parse(fs.readFileSync(pkg, 'utf8'));
    if (target.name !== name || target.dsh?.bundle?.patch !== './cordis.patch.yml') throw conflict;
  }
  if (uninstall) {
    delete manifest.dependencies[name];
    settings.bundles = bundles.filter(x => x !== name);
  } else {
    manifest.dependencies[name] = `file:${root}`;
    settings.bundles = registered ? bundles : [...bundles, name];
  }
  return { dir, modules, linkDir, manifestPath, original, oldTarget, mode: file.mode & 0o777,
    next: JSON.stringify(manifest, null, 2) + '\n' };
}

function apply(change, uninstall) {
  const { dir, modules, linkDir, manifestPath, original, oldTarget, mode, next } = change;
  const backup = `${manifestPath}.bak-${Date.now()}-${randomUUID()}`;
  const temp = fs.mkdtempSync(path.join(dir, '.predictions-'));
  const staged = path.join(temp, 'package.json');
  const saved = path.join(temp, 'previous');
  let created = false, moved = false, linked = false;
  try {
    fs.writeFileSync(staged, next, { mode, flag: 'wx' });
    fs.writeFileSync(backup, original, { mode: 0o600, flag: 'wx' });
    if (!stat(modules)) { fs.mkdirSync(modules); created = true; }
    if (oldTarget) {
      fs.renameSync(linkDir, saved);
      moved = true;
      if (fs.readlinkSync(saved) !== oldTarget) throw new Error('Plugin link changed during installation');
    }
    if (!uninstall) {
      fs.symlinkSync(root, linkDir, 'dir');
      linked = true;
    }
    if (fs.readFileSync(manifestPath, 'utf8') !== original) throw new Error('Profile changed during installation');
    fs.renameSync(staged, manifestPath);
  } catch (error) {
    if (linked && fs.readlinkSync(linkDir) === root) fs.unlinkSync(linkDir);
    if (moved && !stat(linkDir)) fs.renameSync(saved, linkDir);
    if (created) fs.rmdirSync(modules);
    if (stat(staged)) fs.unlinkSync(staged);
    fs.rmdirSync(temp);
    throw error;
  }
  if (moved) fs.unlinkSync(saved);
  fs.rmdirSync(temp);
  return backup;
}

export function runInstall(argv = process.argv.slice(2)) {
  const { profile, dryRun, uninstall } = parseArgs(argv);
  const change = plan(profile, uninstall);
  const { manifestPath, linkDir } = change;
  const action = uninstall ? 'uninstall' : 'install';
  if (dryRun || (uninstall && !change.oldTarget)) {
    console.log(`${dryRun ? '[dry-run]' : '[not installed]'} ${action}: ${linkDir}`);
  } else {
    const lock = path.join(change.dir, `.${name}.lock`);
    fs.mkdirSync(lock);
    try {
      const current = plan(profile, uninstall);
      if (current.original !== change.original || current.oldTarget !== change.oldTarget) throw new Error('Profile changed; retry');
      const backup = apply(current, uninstall);
      console.log(`${action}: ${linkDir} (backup: ${backup}). Restart DeepSeek Harness to apply.`);
    } finally {
      fs.rmdirSync(lock);
    }
  }
  return { action, profile, manifestPath, linkDir };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { runInstall(); } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
  }
}
