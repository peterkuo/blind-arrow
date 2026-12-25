import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { fixedHTML } from './history.mjs';
import { offlineHTML } from './offline.mjs';
import { isAllowedPreviewFile } from './preview.mjs';
import { validateDirectoryNames } from './directory-names.mjs';

const { messages, detectLanguage } = createRequire(import.meta.url)('../locales.js');
const { PROMPT_DECKS, APP_COPY } = createRequire(import.meta.url)('../prompts-data.js');
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const stripMoreApps = html =>
  html.replace(/<a id="moreApps" href="https:\/\/peterkuo\.github\.io\/webApps\/" target="_blank" rel="noopener noreferrer"[^>]*>[^<]*<\/a>/, '');

test('manual update instructions require a visible update control', () => {
  const page = read('index.html');
  assert.match(page, /id="update"[^>]*hidden[^>]*>[^<]*<\/button>\s*<p data-text="browserUpdates"/);
  assert.match(read('style.css'), /#update\[hidden\]\s*\{\s*display:\s*none/);
  assert.match(page, /id="offline"[\s\S]*?<\/a>\s*<p data-text="downloadHelp"/);
  assert.doesNotMatch(read('offline.html'), /data-text="(?:updates|browserUpdates|downloadHelp)"/);
});

test('18 languages shell complete and primary language fallback', () => {
  assert.equal(Object.keys(messages).length, 18);
  for (const [lang, t] of Object.entries(messages)) {
    assert.equal(detectLanguage([lang]), lang);
    for (const field of Object.keys(messages.en)) assert.ok(t[field]?.trim(), lang + ' ' + field);
    for (const [, field] of read('index.html').matchAll(/data-text="([^"]+)"/g)) assert.ok(t[field], field);
  }
  assert.equal(detectLanguage(['pl-PL', 'pt-BR']), 'en');
  assert.equal(detectLanguage(['zh-Hant-CN']), 'zh-TW');
  assert.equal(detectLanguage(['zh-Hans-HK']), 'zh-CN');
  assert.equal(detectLanguage([], 'fr-CA'), 'fr');
});

test('one portable file with same version, R042 credit link and full license', () => {
  const html = read('offline.html');
  assert.equal(html, offlineHTML(), 'Rebuild with node tools/offline.mjs');
  assert.ok(html.includes(read('LICENSE').trimEnd()));
  assert.match(read('version.js').trim(), /^const RELEASE = 'v(?:\d{3}|[1-9]\d{3,})';$/);
  assert.ok(html.includes(read('version.js').trim()));
  assert.match(html, /<a id="moreApps" href="https:\/\/peterkuo\.github\.io\/webApps\/" target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(stripMoreApps(html), /(?<!\.)\b(?:href|src)\s*=|goatcounter|google-site-verification/i);
  assert.doesNotMatch(read('style.css'), /@import\b|url\(/i);
  assert.match(read('index.html'), /href="\.\/offline\.html" download="blind-arrow\.html"/);
});

test('R042 plain-text Beta header credit, no duplicate IDs, no hardcoded root paths', () => {
  const html = read('index.html');
  const ver = read('version.js').trim().match(/^const RELEASE = '(v\d+)';$/)[1];
  const header = html.match(/<header\b[\s\S]*?<\/header>/)[0];
  assert.ok(header.includes(`<span id="version">${ver}</span><span class="beta-tag"> · Beta</span> by TaiOne`));
  assert.doesNotMatch(header, /<a\b/);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, new Set(ids).size, 'Duplicate id found');
  assert.doesNotMatch(html, /(?:href|src)="\/(?!\/)/, 'No hardcoded root-relative paths');
});

test('keyboard shortcuts trigger the download link', () => {
  let keydown, calls = 0;
  runInNewContext(read('download.js'), {
    document: {
      addEventListener(type, fn) { if (type === 'keydown') keydown = fn; },
      getElementById(id) { assert.equal(id, 'offline'); return { click() { calls++; } }; }
    }
  });
  for (const [ctrlKey, metaKey] of [[false, true], [true, false], [false, false]]) {
    keydown({ ctrlKey, metaKey, key: 's', cancelable: true, preventDefault() {} });
  }
  assert.equal(calls, 2);
});

test('cache and home screen assets are local', () => {
  const files = new Set();
  const self = { registration: { scope: 'https://example.org/project/' }, addEventListener() {} };
  runInNewContext(read('sw.js') + '\nfor (const f of files) seen.add(f);',
    { self, seen: files, importScripts() {}, RELEASE: 'test' });
  for (const f of files) assert.ok(f.startsWith('./') && existsSync(f), f);
  for (const [, url] of read('index.html').matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) assert.ok(files.has(url), url);
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.scope, './');
  assert.equal(manifest.start_url, './');
  for (const icon of manifest.icons) assert.ok(files.has(icon.src), icon.src);
});

test('Help distinguishes browser and installed updates from fixed offline files', () => {
  const page = read('index.html');
  const file = read('offline.html');
  assert.match(page, /id="update".*data-text="checkUpdate"/);
  assert.match(page, /id="update"[\s\S]*?data-text="browserUpdates"[\s\S]*?id="offline"[\s\S]*?data-text="downloadHelp"/);
  assert.match(file, /data-text="fixedVersion"/);
  assert.doesNotMatch(file, /data-text="updates"|serviceWorker|location\.reload|id="offline"|id="update"|\bfetch\(/);
  for (const t of Object.values(messages)) {
    for (const key of ['checking', 'latest', 'updated', 'updateFailed', 'checkUpdate']) assert.ok(t[key]?.trim());
    assert.ok(t.updates.includes(t.checkUpdate) && t.downloadHelp.includes('HTML'));
    assert.ok(t.updates && t.browserUpdates && t.updates !== t.browserUpdates && t.fixedVersion.includes('HTML'));
  }
  assert.equal(messages['zh-TW'].checkUpdate, '檢查更新並安裝');
});

test('a download keeps the blank HTML for the displayed release', async () => {
  const file = read('offline.html');
  for (const match of [true, false]) {
    const link = { href: './offline.html' };
    const urls = [];
    runInNewContext(read('version.js') + '\n' + read('download.js'), {
      document: { getElementById: () => link, addEventListener() {} },
      installedMode: true, window: { caches: {} },
      navigator: { serviceWorker: { ready: Promise.resolve({ scope: 'https://example.org/app/' }) } },
      caches: {
        match: async (url, options) => {
          assert.equal(options.cacheName, 'webapp:https://example.org/app/:manual');
          return new Response(match ? file : file.replace(read('version.js').trim(), "const RELEASE = 'other';"));
        }
      },
      URL: { createObjectURL(blob) { urls.push(blob); return 'blob:snapshot'; } }
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(link.href, match ? 'blob:snapshot' : './offline.html');
    if (match) assert.equal(await urls[0].text(), file);
  }
});

test('only a click checks for updates and active game prevents a reload', async () => {
  for (const busy of [false, true]) {
    let checks = 0, reloads = 0;
    const hint = { dataset: { text: 'browserUpdates' } };
    const elements = { update: {}, updateStatus: { dataset: {} }, language: { addEventListener() {} } };
    const document = {
      documentElement: { lang: 'en' }, visibilityState: 'visible',
      getElementById: id => elements[id],
      querySelector: q => q === '[data-text="browserUpdates"]' ? hint : q === 'dialog#helpDialog' ? { open: true } : null
    };
    const active = {
      postMessage(message, [port]) {
        assert.equal(message, 'check-and-update');
        checks++;
        port.postMessage(2);
      }
    };
    const navigator = { standalone: true, serviceWorker: { controller: active, register: async () => ({}), ready: Promise.resolve({ active }) } };
    runInNewContext(read('site.js'), {
      document, navigator, messages, RELEASE: 'v001', currentScreen: busy ? 'play' : 'setup',
      matchMedia: () => ({ matches: true }),
      URLSearchParams, MessageChannel, setTimeout, clearTimeout,
      location: { protocol: 'https:', search: '', reload: () => reloads++ }
    });
    assert.equal(hint.dataset.text, 'updates');
    assert.equal(checks, 0);
    await elements.update.onclick();
    assert.equal(checks, 1);
    assert.equal(reloads, busy ? 0 : 1);
    assert.equal(elements.updateStatus.textContent, messages.en.updated);
  }
});

test('reserve extra space below the top inset and keep language selector wide', () => {
  assert.match(read('index.html'), /viewport-fit=cover/);
  const css = read('style.css');
  assert.match(css, /calc\(env\(safe-area-inset-top,\s*0px\) \+ var\(--top-gap\)\)/);
  assert.match(css, /--top-gap:\s*[1-9]\d*px/);
  assert.match(css, /#language\s*\{[\s\S]*?min-width:\s*max\(7\.4rem,\s*112px\)[\s\S]*?white-space:\s*nowrap/);
});

test('localized public directory names (18 locales)', () => {
  const names = JSON.parse(read('tools/directory-names.json'));
  assert.deepEqual(Object.keys(names).sort(), Object.keys(messages).sort());
  validateDirectoryNames(names, 'blind-arrow');
});

test('one public GoatCounter visit, isolated from private URLs and offline use', () => {
  const entry = 'https://peterkuo.github.io/blind-arrow/';
  const code = read('site.js').split('// Count public page visits only.')[1].split('// End page count.')[0];
  function simulate(url, online = true, frame = false) {
    const hits = [], handlers = new Set();
    const document = {
      visibilityState: 'hidden', title: 'private',
      addEventListener: (_, fn) => handlers.add(fn),
      removeEventListener: (_, fn) => handlers.delete(fn)
    };
    const self = {};
    runInNewContext(code.slice(code.indexOf('\n')), {
      location: new URL(url), navigator: { onLine: online }, window: { self, top: frame ? {} : self },
      document, fetch: (u, options) => { hits.push([new URL(u), options]); return Promise.reject(Error('blocked')); }
    });
    document.visibilityState = 'visible';
    for (let i = 0; i < 2; i++) for (const fn of handlers) fn();
    return hits;
  }
  for (const suffix of ['?lang=zh-TW&room=secret#hash', 'index.html']) {
    const hits = simulate(entry + suffix);
    assert.equal(hits.length, 1);
    const [[u, options]] = hits;
    assert.equal(u.origin + u.pathname, 'https://taione.goatcounter.com/count');
    assert.deepEqual([...u.searchParams.keys()], ['p', 't', 'rnd']);
    assert.equal(u.searchParams.get('p'), '/blind-arrow/');
    assert.equal(u.searchParams.get('t'), 'blind-arrow');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'origin');
  }
  for (const addr of ['file:///blind-arrow/index.html', 'http://localhost/blind-arrow/',
    'https://example.org/blind-arrow/', entry + 'offline.html']) {
    assert.equal(simulate(addr).length, 0);
  }
  assert.equal(simulate(entry, false).length, 0);
  assert.equal(simulate(entry, true, true).length, 0);
});

test('archive index valid and fixedHTML blocks networked or unisolated storage', () => {
  const rows = JSON.parse(read('history/index.json'));
  const blocked = JSON.parse(read('tools/blocked-versions.json'));
  assert.ok(Array.isArray(rows) && Array.isArray(blocked));
  assert.deepEqual(readdirSync('history').sort(), ['index.json', ...rows.map(r => r.version + '.html')].sort());
  const html = read('offline.html'), license = read('LICENSE');
  const version = html.match(/const RELEASE = '(v\d+)';/)[1];
  const archived = fixedHTML(html, version, license);
  assert.match(archived, /Content-Security-Policy/);
  assert.doesNotMatch(archived, /serviceWorker|goatcounter/i);
  assert.throws(() => fixedHTML(html + 'fetch(url)', version, license));
  assert.throws(() => fixedHTML(html, version, ''));
  assert.throws(() => fixedHTML(html + 'localStorage.clear()', version, license));
});

test('preview server allows every local asset referenced by index.html and sw.js', () => {
  const files = new Set();
  const self = { registration: { scope: 'https://example.org/project/' }, addEventListener() {} };
  runInNewContext(read('sw.js') + '\nfor (const f of files) seen.add(f);',
    { self, seen: files, importScripts() {}, RELEASE: 'test' });
  for (const [, url] of read('index.html').matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) files.add(url);
  for (const f of files) {
    if (f === './') continue;
    assert.ok(isAllowedPreviewFile(f.replace(/^\.\//, '')), 'preview.mjs must allow ' + f);
  }
});

test('prompts-data.js has 4 decks with 88 unique bilingual prompts and matching copy keys', () => {
  const deckKeys = ['dinner', 'workplace', 'drinks', 'friends'];
  assert.deepEqual(Object.keys(PROMPT_DECKS), deckKeys);
  const all = deckKeys.flatMap(k => PROMPT_DECKS[k].prompts);
  assert.equal(all.length, 88);
  assert.equal(new Set(all.map(p => p['zh-TW'])).size, 88, 'Duplicate zh-TW prompt');
  assert.equal(new Set(all.map(p => p.en)).size, 88, 'Duplicate en prompt');
  for (const p of all) {
    assert.ok(p['zh-TW'].trim() && p.en.trim());
  }
  assert.deepEqual(Object.keys(APP_COPY['zh-TW']).sort(), Object.keys(APP_COPY.en).sort());
  const code = read('prompts-data.js') + '\n' + read('app.js');
  assert.doesNotMatch(code, /\bfetch\s*\(|XMLHttpRequest|WebSocket|https?:\/\/(?!peterkuo\.github\.io\/blind-arrow\/|www\.w3\.org\/2000\/svg)/);
});

test('R037 from=webApps overrides standalone mode and isolates browser cache', async () => {
  const hint = { dataset: { text: 'browserUpdates' } };
  const elements = { update: { hidden: false }, updateStatus: { dataset: {} }, language: { addEventListener() {} } };
  let replaced = null;
  const active = { postMessage() {} };
  runInNewContext(read('site.js'), {
    document: {
      documentElement: { lang: 'en', dataset: {} }, visibilityState: 'visible',
      getElementById: id => elements[id],
      querySelector: q => q === '[data-text="browserUpdates"]' ? hint : null
    },
    navigator: { standalone: true, serviceWorker: { controller: active, register: async () => ({}), ready: Promise.resolve({ active }) } },
    messages, RELEASE: 'v001', currentScreen: 'setup',
    matchMedia: () => ({ matches: true }),
    history: { state: null, replaceState(_, __, u) { replaced = u; } },
    URLSearchParams, MessageChannel, setTimeout, clearTimeout,
    location: { protocol: 'https:', pathname: '/blind-arrow/', search: '?lang=zh-TW&from=webApps&__launch=browser', hash: '', reload() {} }
  });
  assert.equal(elements.update.hidden, true);
  assert.equal(replaced, '/blind-arrow/?lang=zh-TW');
});

test('R2 spec baseline: OG meta, CSS tokens, tap min, reduced motion, error boundary, no external CDNs', () => {
  const html = read('index.html');
  const css = read('style.css');
  const app = read('app.js');

  for (const prop of ['og:type', 'og:title', 'og:description']) {
    assert.match(html, new RegExp(`<meta property="${prop}" content="[^"]+">`));
  }
  for (const token of ['--bg:', '--surface:', '--ink:', '--accent:', '--line:', '--radius:', '--tap-min: 44px']) {
    assert.ok(css.includes(token), `Missing CSS token ${token}`);
  }
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /:focus-visible\s*\{/);
  assert.match(app, /SCHEMA_VERSION\s*=\s*1/);
  assert.match(app, /TOAST_MS\s*=\s*1800/);
  assert.match(app, /addEventListener\('error'/);
  assert.match(app, /addEventListener\('unhandledrejection'/);
  assert.match(html, /id="errorBoundary"[^>]*hidden/);
  assert.doesNotMatch(stripMoreApps(html), /(?:href|src)="https?:\/\/(?!peterkuo\.github\.io\/)/i);
  assert.ok(existsSync('.github/workflows/verify.yml') || existsSync('docs/ci-verify.yml.example'));
  assert.ok(existsSync('tools/smoke.mjs'));
});
