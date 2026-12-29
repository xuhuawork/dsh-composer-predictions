import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runInstall } from "../scripts/install.mjs";

const name = 'dsh-composer-predictions';
function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'profile-'));
  const before = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  t.after(() => {
    if (before === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = before;
    fs.rmSync(home, { recursive: true, force: true });
  });
  const dir = path.join(home, 'profiles', 'desktop');
  const modules = path.join(dir, 'node_modules');
  const file = path.join(dir, 'package.json');
  fs.mkdirSync(modules, {recursive:true});
  fs.writeFileSync(file, '{}');
  return {home,dir,modules,file,link:path.join(modules,name)};
}

for (const args of [[], ['--uninstall']]) {
  test(`protect local files and foreign registrations: ${args[0] || 'install'}`, t => {
    const {home,dir,modules,file,link} = fixture(t);
    fs.mkdirSync(link);
    const note = path.join(link,'local-note');
    fs.writeFileSync(note,'keep');
    assert.throws(() => runInstall(args));
    assert.equal(fs.readFileSync(note,'utf8'),'keep');
    fs.renameSync(link,link+'.saved');
    fs.writeFileSync(link,'keep');
    assert.throws(() => runInstall(args));
    assert.equal(fs.readFileSync(link,'utf8'),'keep');
    fs.unlinkSync(link);
    fs.symlinkSync(home,link);
    assert.throws(() => runInstall(args));
    assert.equal(fs.readlinkSync(link),home);
    fs.unlinkSync(link);
    for (const data of [{dependencies:{[name]:'latest'}},{dsh:{profile:{bundles:[name]}}},{dependencies:[]},{dsh:{profile:{bundles:{}}}}]) {
      fs.writeFileSync(file,JSON.stringify(data));
      assert.throws(() => runInstall(args));
      assert.equal(fs.readFileSync(file,'utf8'),JSON.stringify(data));
    }
    fs.writeFileSync(file,'{}');
    fs.renameSync(modules,modules+'.saved');
    fs.symlinkSync(home,modules);
    assert.throws(() => runInstall(args));
    assert.equal(fs.readdirSync(dir).some(f=>f.includes('.bak-')),false);
  });
}

test('reject ambiguous arguments and profile escapes before writing', t => {
  const {dir,file} = fixture(t);
  fs.symlinkSync(dir,path.join(dir,'..','alias'));
  for (const args of [['--wrong'],['--profile'],['--profile='],['--profile','--dry-run'],['--profile=../profiles/desktop'],['--profile=alias'],['--profile=desktop','--profile','desktop'],['--dry-run','--dry-run']]) {
    assert.throws(() => runInstall(args));
  }
  assert.equal(fs.readFileSync(file,'utf8'),'{}');
});

test('upgrade matching local install and undo link changes on manifest failure', t => {
  const {home,file,link} = fixture(t);
  const old = path.join(home,'old');
  fs.mkdirSync(old);
  fs.copyFileSync(new URL('../package.json',import.meta.url),path.join(old,'package.json'));
  fs.symlinkSync(old,link);
  const original = JSON.stringify({dependencies:{[name]:`file:${old}`},dsh:{profile:{bundles:[name]}}});
  fs.writeFileSync(file,original);
  const rename = fs.renameSync;
  const mock = t.mock.method(fs,'renameSync',(src,dest)=>{
    if (dest===file) throw Error('simulated failure');
    return rename(src,dest);
  });
  for (const args of [[],['--uninstall']]) {
    assert.throws(()=>runInstall(args),/simulated failure/);
    assert.equal(fs.readlinkSync(link),old);
    assert.equal(fs.readFileSync(file,'utf8'),original);
  }
  mock.mock.restore();
  runInstall([]);
  assert.equal(fs.readlinkSync(link),fs.realpathSync('.'));
  runInstall(['--uninstall','--dry-run']);
  assert.ok(fs.lstatSync(link).isSymbolicLink());
});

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
