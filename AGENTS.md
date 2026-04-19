Repository guidelines
=====================

Project structure & module organization
---------------------------------------

Core source lives in *src/*. *src/plugin.ts* contains the markdown-it plugin,
*src/jsr.ts* handles JSR API fetching and index construction, and *src/mod.ts*
re-exports the public API. The root *mod.ts* is the package entrypoint. Tests
live beside the implementation in _src/\*.test.ts_, with snapshots in
*src/__snapshots__/*. *dnt.ts* builds the npm package into *npm/*; treat *npm/*
as generated output and avoid manual edits there. *shim/event.ts* provides the
custom shim used during npm packaging.


Build, test, and development commands
-------------------------------------

Use Deno for local work:

 -  `deno task check` runs type-checking and `deno lint`.
 -  `deno task test` runs the test suite with the file, write, and `jsr.io` network
    permissions required by the snapshot and cache tests.
 -  `deno task dnt` builds the npm package in *npm/*.
 -  `deno task dnt 0.5.0` builds a package with an explicit version, matching the
    release flow in CI.


Coding style & naming conventions
---------------------------------

Follow the existing TypeScript style: 2-space indentation, semicolons, double
quotes, and named exports for public APIs. Prefer small pure helpers in
*src/jsr.ts* and keep plugin integration in *src/plugin.ts*. Use `camelCase`
for functions and variables, `PascalCase` for interfaces and types, and keep
package/version string types explicit where possible. Let `deno fmt` and
`deno lint` be the final authority before opening a PR.


Testing guidelines
------------------

Tests use Deno's built-in test runner plus `@std/testing/snapshot`. Add focused
`Deno.test(...)` cases next to the relevant module. When renderer output or JSR
index normalization changes, review the corresponding
_src/\_\_snapshots\_\_/\*.snap_ diff carefully. There is no stated coverage
threshold, but changes should include tests for both success paths and edge
cases.


Commit & pull request guidelines
--------------------------------

Recent history uses short, imperative commit subjects such as
`Handle null label in jsrRef plugin` and `Fix up dnt issues`. Keep commits
narrowly scoped and descriptive. PRs should summarize behavior changes, mention
any release or packaging impact, link related issues when applicable, and
include the exact validation run locally, typically `deno task check` and
`deno task test`.
