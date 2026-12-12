# gitparts — Master Specification

Consolidated distillation of the session: product spec, competitive landscape, verified code state, and personal operating principles. Zero filler. Edge-of-value stated explicitly.

---

## 1. The Product

**gitparts** is a zero-dependency, client-side tool for manual GitHub repo curation into LLM context. Two files ship; nothing else does.

### picker.html (the product)
Single-file app. No build step, no server, no sign-in beyond a GitHub token pasted locally.

Core mechanics:
- **Repo resolution.** `parseRepo` accepts owner/repo shorthand, blob URLs, tree URLs, and full clone URLs. Default branch resolved via API; every fetch pins `?ref=` so moved/deleted files surface as explicit errors rather than silent wrong-content.
- **Recursive tree fetch.** Git Trees API with pagination and truncation guard — refuses to pretend a >100k-file tree loaded fully.
- **Manual picking only.** Deliberate: whole-repo dumping is solved elsewhere. The value is human selection + ordering + budgeting.
- **Drag-and-drop ordering.** Order = prompt order. Keyboard-accessible (Alt+↑/↓).
- **Live token budget.** chars÷4 heuristic, displayed continuously. Hard enforcement at export: over-budget blocks copy/export until trimmed. Budget is a first-class constraint, not a suggestion.
- **Provenance links.** Every exported file carries `https://github.com/{owner}/{repo}/blob/{branch}/{path}#L{start}-L{end}` — clickable source-of-truth anchors in the paste target.
- **Binary handling.** Extension denylist → skipped by default, listed as skipped with reason. Explicit add triggers raw fetch; binary detected from content bytes (NUL / high control-char ratio), never extension alone. Binary entries render as provenance stubs, not garbage text.
- **Fence safety.** Per-file fence computed from longest backtick run in content, escalated to tilde fences if needed. A file containing ``` cannot break the bundle. Verified safe (over-escalation is harmless).
- **Export formats.** Markdown bundle (default), plus alternatives; all carry provenance. Copy-to-clipboard and download.
- **Rate limits.** Primary path is unauthenticated search/tree browsing; token optional for private repos and higher limits. Token stays in memory/localStorage; never leaves the browser except to api.github.com.

### index.html
21-line splash linking to picker and a private "judged strip" (relative link — breaks on root-domain deploy; known, accepted).

### Design stance
- Manual > automatic *for this use case*. Selective packing beats dumping because the human already knows what matters; the tool's job is to make that knowledge cheap to express (order, budget, provenance) rather than to guess relevance.
- Provenance is non-negotiable. An LLM bundle without source links is unauditable.
- Browser-native is the moat. Install/sign-up/server round-trips are friction that kills the 30-second use case ("grab these 6 files before my context window closes").

---

## 2. Competitive Landscape

### Direct wedge (unique combination)
No shipped tool combines: browser-native + manual pick + drag ordering + hard token budget + per-file provenance links + zero install. That intersection is empty. gitparts occupies it.

### Tier 1 — adjacent, not equivalent
- **repomix** — CLI, whole-repo packer, config-driven include/exclude. Strongest overall; different philosophy (automate the choice vs. make the choice cheap). Has token counting but no interactive budget UI, no provenance links.
- **gitingest** — URL→prompt converter, web + CLI. Closest UX neighbor. Whole-tree ingest; no pick mode, no ordering, no budget enforcement. **The real threat:** one PR away from adding a checkbox tree.
- **mcp3-dumper / mcp3** — browser-extension packers. Nearest competitors to the browser story; MCP-oriented, no budget/provenance discipline.

### Tier 2 — long tail worth naming
repo-to-text, code2prompt (Python, Jinja templating, some AST awareness), prompt-tower, repoprompts, context-pack family, assorted sub-5-star GitHub utilities. Most lack two things gitparts has (budget + provenance) and several have one thing gitparts lacks: **AST-aware dependency-graph trimming** (pull a symbol, auto-include its transitive deps). That is the strongest candidate for a v2 feature — it attacks the cost of manual picking without abandoning it.

### Noise (edge of distinct value)
Beyond ~15–20 named tools: MCP wrappers around tier-1 CLIs, VS Code extensions calling the same APIs, forks/clones, benchmark repos, tiny instruction packs. Repetition dominates. Digging further yields no new distinct categories.

### Honest scale
~15–20 distinct projects worth knowing. ~100+ total hits. Value ends at the tier boundary; below it is packaging churn.

### Strategic risks (ranked)
1. gitingest ships a pick-mode toggle.
2. AST-aware selective packers (code2prompt lineage) make manual picking feel slow.
3. The private judged half is unreachable off-tailnet — the split product can't be demoed end-to-end publicly.

---

## 3. Verified Code State

Changes made this session (committed to branch `qwen-code-ab3f2c36-a235-4575-bd07-4e44f13f843f`, snapshots `65c90d1` + `bb81611`; +209/−1 vs `main`):

1. **picker.html** — removed dead `id="queueEmpty"` (element referenced nowhere in JS or CSS).
2. **tests/smoke.js** — added. 119 lines, 14 assertions, all passing (`node tests/smoke.js`). Coverage: `parseRepo` input variants, binary detection from content bytes, fence escalation logic, bundle structure/provenance formatting, budget arithmetic.
3. **SPEC.md** — added. This document.

Verified nits:
- `encBranch()` pre-assignment usage — harmless (value assigned before read is correct in all reachable paths).
- Fence over-escalation — safe; longer fences are always valid.
- `parseRepo` edge case — documented known quirk; pathological inputs degrade to an explicit error, never wrong output.
- Judge relative link — broken on root-domain deploy; accepted trade-off, fix at deploy time with absolute URL.

Open items: merge branch to `main`; wire smoke tests into a pre-push hook or CI if the repo ever gets either.

---

## 4. Operating Principles (personal synthesis)

Distilled from how the work in this session was directed:

- **Cut noise, find the edge.** Survey exhaustively up front; stop when finds repeat, not when the list looks impressive. Say where distinct value ends.
- **Verification over trust.** Nothing claimed without a check. Tests exist to prove the claims about the code, not to decorate the repo.
- **Precision tools beat clever ones.** Provenance links, hard budgets, explicit errors — the tool earns trust by refusing to hide uncertainty.
- **Autonomy via self-reliance.** Zero dependencies, client-side, local tokens. Systems you can read in one sitting are systems you control.
- **Efficiency as aesthetic.** Drip-feeding, confirmation dances, and padding are failures of respect for the reader's time. Deliver the complete thing once.

The through-line: meaning here comes from building small, auditable instruments that turn a chaotic landscape into a bounded, ordered artifact — and from insisting the artifact tell the truth about its own limits.
