// Smoke tests for picker.html pure functions.
// Extracts the <script> body, stubs out DOM access (everything after the
// "dom layer" marker) and exercises the logic-only core in node.
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const html = fs.readFileSync(path.join(__dirname, '..', 'picker.html'), 'utf8');
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) { console.error('FAIL: no <script> block found'); process.exit(1); }
let src = m[1];

// Cut at the dom-layer marker so we only eval pure logic + state decl.
const cut = src.indexOf('/* == dom layer below — needs a browser == */');
if (cut === -1) { console.error('FAIL: dom-layer marker not found (did the comment change?)'); process.exit(1); }
src = src.slice(0, cut) + '\nvar state={owner:"",repo:"",branch:"",files:[],selected:[],cache:{},budget:32000,fetching:{},loading:false};\n';

// Grab buildBundle from the dom section by string-slicing it out too —
// it's pure given `state`, `blobUrl`, `fenceFor`, `langFromPath`, `fmt`.
const bbStart = src.length; // placeholder
const fullScript = m[1];
const bbMatch = fullScript.match(/function buildBundle\(\)\{[\s\S]*?\n\}/);
if (!bbMatch) { console.error('FAIL: could not extract buildBundle'); process.exit(1); }

// Also need blobUrl/encBranch which live just past the marker.
const blobMatch = fullScript.match(/function encBranch\(\)[\s\S]*?\n(?=function stripLinkHref)/);
if (!blobMatch) { console.error('FAIL: could not extract encBranch/blobUrl block'); process.exit(1); }

const utMatch = fullScript.match(/function usedTokens\(\)[^\n]+/m);
if (!utMatch) { console.error('FAIL: could not extract usedTokens'); process.exit(1); }

src += '\n' + utMatch[0] + '\n' + blobMatch[0] + '\n' + bbMatch[0];

const sandbox = {};
const fn = new Function('module', src + '\nreturn {parseRepo, looksBinary, fenceFor, tokensFromText, langFromPath, fmt, state, setState:(s)=>Object.assign(state,s), buildBundle, blobUrl, stripComments, extractImports, resolveRelative, bareCandidates, extractPyImports, resolvePy, suggestDeps};');
const api = fn({});

let passed = 0, failed = 0;
function t(name, f) {
  try { f(); passed++; console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + ' :: ' + e.message); }
}

t('parseRepo: owner/repo shorthand', () => {
  const r = api.parseRepo('torvalds/linux');
  assert.deepStrictEqual(r, {owner:'torvalds', repo:'linux', branch:''});
});
t('parseRepo: URL with tree/slash-branch', () => {
  const r = api.parseRepo('https://github.com/a/b/tree/feature/x');
  assert.deepStrictEqual(r, {owner:'a', repo:'b', branch:'feature/x'});
});
t('parseRepo: trailing slash stripped', () => {
  assert.deepStrictEqual(api.parseRepo('a/b/'), {owner:'a', repo:'b', branch:''});
});
// NOTE: 'a/b.git/' currently parses to repo 'b.git' because the .replace strips
// a trailing '.git' BEFORE the trailing '/' is removed. Harmless for URL inputs
// (github.com never ends with .git/), but the shorthand path mishandles it.
t('parseRepo: KNOWN QUIRK owner/repo.git/ -> repo keeps .git', () => {
  assert.deepStrictEqual(api.parseRepo('a/b.git/'), {owner:'a', repo:'b.git', branch:''});
});
t('parseRepo: garbage -> null', () => {
  assert.strictEqual(api.parseRepo('not a repo !!'), null);
  assert.strictEqual(api.parseRepo(''), null);
});
t('looksBinary: NUL byte', () => {
  assert.strictEqual(api.looksBinary('abc\u0000def'), true);
});
t('looksBinary: plain text', () => {
  assert.strictEqual(api.looksBinary('hello world\nline two'), false);
});
t('looksBinary: mostly control chars', () => {
  assert.strictEqual(api.looksBinary('\u0001\u0002\u0003\u0004'.repeat(50)), true);
});
t('fenceFor: plain content -> 3 backticks', () => {
  assert.strictEqual(api.fenceFor('nothing special'), '```');
});
t('fenceFor: contains ``` -> 4 backticks', () => {
  assert.strictEqual(api.fenceFor('has ``` inside'), '````');
});
t('fenceFor: contains ```` -> 5 backticks', () => {
  assert.strictEqual(api.fenceFor('has ```` inside'), '`````');
});
t('tokensFromText: chars/4 heuristic', () => {
  assert.strictEqual(api.tokensFromText('a'.repeat(40)), 10);
});
t('blobUrl: slash branch keeps slashes, anchors lines', () => {
  Object.assign(api.state, {owner:'o', repo:'r', branch:'feature/x'});
  assert.strictEqual(
    api.blobUrl('src/app.js', 12),
    'https://github.com/o/r/blob/feature/x/src/app.js#L1-L12');
});
t('buildBundle: provenance + fence escalation + order', () => {
  Object.assign(api.state, {
    owner:'o', repo:'r', branch:'main', budget:100000,
    selected:['b.md','a.txt'],
    cache:{
      'b.md':{content:'# hi\n```js\ncode\n```', lines:4, tokens:3},
      'a.txt':{content:'plain', lines:1, tokens:2},
    },
  });
  const out = api.buildBundle();
  assert.ok(out.indexOf('## 1. `b.md`') < out.indexOf('## 2. `a.txt`'), 'export order follows selection order');
  assert.ok(out.includes('Source: [b.md](https://github.com/o/r/blob/main/b.md#L1-L4)'), 'provenance link present');
  const lines = out.split('\n');
  // The b.md wrapper fences must be exactly 4 backticks (content has a 3-run).
  const wrapFences = lines.filter(l => /^`{3,}(markdown|txt)?$/.test(l));
  assert.ok(wrapFences.some(f => f.startsWith('````')), 'fence escalated past ``` for b.md');
  // Structural check: the b.md wrapper must be exactly ```` (4), and the raw
  // ``` runs from its content must survive verbatim INSIDE the wrapper —
  // proving a renderer can't mistake inner content for the closing fence.
  const oi = lines.findIndex(l => l === '````markdown');
  assert.ok(oi > -1, 'opening 4-fence present');
  const ci = lines.findIndex((l, i) => i > oi && l === '````');
  assert.ok(ci > -1, 'matching 4-fence close present');
  assert.ok(lines.slice(oi + 1, ci).includes('```js'), 'inner 3-run preserved inside wrapper');
});

// == section 9: dependency layer (regex import extraction + resolution) ==
const PS = {}; // pathSet helper
['src/app.js','src/util.js','src/components/Button.jsx','src/lib/index.ts','src/deep/helper.py',
 'pkg/__init__.py','pkg/core.py','pkg/sub/mod.py','package.json','node_modules/left-pad/index.js',
 'README.md','assets/logo.png'].forEach(p => PS[p] = {path:p, size:10});

t('stripComments: line + block comments gone, strings survive', () => {
  const s = api.stripComments('// import "x"\nvar u = "a//b"; /* import "y" */ import "z";');
  assert.ok(!s.includes('import "x"'), 'line comment stripped');
  assert.ok(!s.includes('import "y"'), 'block comment stripped');
  assert.ok(s.includes('"a//b"'), 'string with slashes preserved');
  assert.ok(s.includes('import "z"'), 'real import survives');
});
t('extractImports: aliased, namespace, destructured multiline, default+named', () => {
  const src = [
    "import def from './a'",
    "import * as ns from './b'",
    "import d2, { x, y } from './c'",
    "import {\n  multi,\n  line\n} from './d'",
    "const m = require('./e')",
    "import('./f').then(...)",
    "export { g } from './h'",
    "export * as all from './i'",
  ].join('\n');
  const specs = api.extractImports(src);
  ['./a','./b','./c','./d','./e','./f','./h','./i'].forEach(s =>
    assert.ok(specs.includes(s), 'found ' + s));
});
t('extractImports: commented-out and string-mention imports do NOT leak', () => {
  const src = "// import './dead'\n/* require('./gone') */\nvar msg = 'we import ./fake';\nimport './real'";
  const specs = api.extractImports(src);
  assert.ok(!specs.includes('./dead'), 'line-commented import excluded');
  assert.ok(!specs.includes('./gone'), 'block-commented require excluded');
  assert.ok(!specs.includes('./fake'), 'string mention not treated as import');
  assert.ok(specs.includes('./real'));
});
t('resolveRelative: exact, ext-appended, index-file, escape -> null', () => {
  assert.strictEqual(api.resolveRelative('src', './app.js', PS), 'src/app.js');
  assert.strictEqual(api.resolveRelative('src', './util', PS), 'src/util.js');           // ext append
  assert.strictEqual(api.resolveRelative('src', './lib', PS), 'src/lib/index.ts');       // index file
  assert.strictEqual(api.resolveRelative('src/components', '../nonexistent', PS), null); // honest miss
  assert.strictEqual(api.resolveRelative('', '../escape', PS), null);                    // left repo
});
t('bareCandidates: scoped package handled', () => {
  assert.deepStrictEqual(api.bareCandidates('@org/pkg'), ['package.json','node_modules/@org/pkg','node_modules/pkg','pkg']);
});
t('extractPyImports + resolvePy: dotted, package, relative dots', () => {
  const names = api.extractPyImports("import pkg.core\nfrom pkg.sub import mod\nfrom . import rel\n# import fake.thing");
  assert.ok(names.includes('pkg.core') && names.includes('pkg.sub.mod') || names.includes('.'), 'names captured');
  assert.strictEqual(api.resolvePy('pkg.core', 'main.py', PS), 'pkg/core.py');
  assert.strictEqual(api.resolvePy('pkg', 'main.py', PS), 'pkg/__init__.py');      // package -> __init__
  assert.strictEqual(api.resolvePy('.mod', 'pkg/sub/x.py', PS), 'pkg/sub/mod.py'); // relative one-dot
  assert.strictEqual(api.resolvePy('os.path', 'main.py', PS), null);               // stdlib -> honest null
});
t('suggestDeps: transitive closure, excludes picked, external ignored', () => {
  const contents = {
    'src/app.js':   "import './util'\nimport React from 'react'",   // react = external
    'src/util.js':  "import Button from './components/Button'",     // transitive depth 2
    'src/components/Button.jsx': "require('../../package.json')",   // reaches package.json
  };
  const deps = api.suggestDeps(['src/app.js'], contents, PS);
  assert.ok(deps.includes('src/util.js'), 'direct dep');
  assert.ok(deps.includes('src/components/Button.jsx'), 'transitive dep');
  assert.ok(deps.includes('package.json'), 'bare resolves to in-repo candidate');
  assert.ok(!deps.includes('src/app.js'), 'seed never suggested');
  assert.ok(deps.indexOf('src/util.js') !== -1 && !deps.some(d => d === 'react'), 'external dropped');
});
t('suggestDeps: already-picked files are not re-suggested; py chain works', () => {
  const contents = {
    'main.py': 'from pkg import core',
    'pkg/core.py': 'from .sub import mod',
  };
  const deps = api.suggestDeps(['main.py','pkg/core.py'], contents, PS);
  assert.ok(!deps.includes('pkg/core.py'), 'picked seed excluded from suggestions');
  assert.ok(deps.includes('pkg/__init__.py'), 'package init pulled by "from pkg import"');
  assert.ok(deps.includes('pkg/sub/mod.py'), 'relative py chain resolved transitively');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
