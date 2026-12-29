import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('composer UI takes neutral foreground and surfaces from the host theme', () => {
  const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
  const css = source.match(/const CSS_TEXT = `([\s\S]*?)`;/)?.[1];
  assert.ok(css);
  assert.doesNotMatch(css, /--dsw-(?:static-deepseek|alias-brand-primary)|#4d6bfe/i);
  assert.match(css, /--dsh-cp-muted:\s*var\(--dsw-alias-label-secondary/);
  assert.match(css, /--dsh-cp-surface:\s*var\(--dsw-specific-input-major/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /aria-pressed=true\]::before[^}]*scaleX\(1\)/);
  assert.match(css, /cp-rise 380ms/);
  assert.match(css, /grid-template-rows 420ms/);
  assert.match(css, /grid-template-rows 320ms[^;]*85ms/);
  assert.match(css, /cp-bar-in 260ms[^;]*115ms/);
  assert.doesNotMatch(css, /scaleY\(\.(78|35)\)/);
  assert.match(css, /line-clamp:2/);
  assert.doesNotMatch(source, /[✦✧↻]/);
  for(const [,path] of readFileSync(new URL('../icon.svg',import.meta.url),'utf8').matchAll(/<path d="([^"]+)"/g)) assert(source.includes(path));
  assert.match(source,/popoverTarget:panelId/);
  assert.doesNotMatch(source, /\.submit\(|getDraft\(|addEventListener\(['"]key/);
  const svg = readFileSync(new URL('../icon.svg', import.meta.url), 'utf8');
  for (const [_, r, g, b] of svg.matchAll(/#([\da-f]{2})([\da-f]{2})([\da-f]{2})/gi)) {
    assert.equal(r.toLowerCase(), g.toLowerCase());
    assert.equal(g.toLowerCase(), b.toLowerCase());
  }
});
