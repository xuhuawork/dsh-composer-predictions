import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('composer UI takes neutral foreground and surfaces from the host theme', () => {
  const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
  const css = source.match(/const CSS_TEXT = `([\s\S]*?)`;/)?.[1];
  assert.ok(css);
  assert.doesNotMatch(css, /--dsw-(?:static-deepseek|alias-brand-primary)|#4d6bfe/i);
  assert.match(css, /--dsh-cp-accent:\s*var\(--dsw-alias-label-secondary/);
  assert.match(css, /--dsh-cp-surface:\s*var\(--dsw-specific-input-major/);
  assert.match(css, /\.dsh-cp-toggle\[data-active="true"\]\s*\{[^}]*color:\s*var\(--dsh-cp-muted\)/);
  assert.match(css, /\.dsh-cp-glider\s*\{[^}]*pointer-events:\s*none/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /\.dsh-cp-travel-aura\s*\{[^}]*pointer-events:\s*none/);
  assert.match(css, /@keyframes dsh-cp-travel[\s\S]*?100%\s*\{ opacity: 0;/);
  assert.match(css, /prefers-reduced-motion:\s*reduce[\s\S]*?\.dsh-cp-travel-aura \{ display: none;/);
  assert.match(source, /hasPointerTarget[\s\S]*?pointerCard.index === idx && hoveredIdx === idx && hoveredOverflow/);
  assert.match(css, /\.dsh-cp-chip\[data-armed="true"\][\s\S]*?245, 158, 11/);
  const svg = readFileSync(new URL('../icon.svg', import.meta.url), 'utf8');
  for (const [_, r, g, b] of svg.matchAll(/#([\da-f]{2})([\da-f]{2})([\da-f]{2})/gi)) {
    assert.equal(r.toLowerCase(), g.toLowerCase());
    assert.equal(g.toLowerCase(), b.toLowerCase());
  }
});
