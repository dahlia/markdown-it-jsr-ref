import { assert, assertEquals, assertMatch } from "@std/assert";
import { parse } from "@std/semver";
import { stub } from "@std/testing/mock";
import {
  fetchIndex,
  fetchLatestVersion,
  fetchSymbols,
  splitPackageName,
  type Symbol,
  type SymbolKind,
} from "./jsr.ts";

function symbolKind(kind: string, char: string, title = kind): SymbolKind {
  return { kind, char, title };
}

function symbol(
  overrides: Partial<Symbol> & Pick<Symbol, "id" | "name" | "file" | "url">,
): Symbol {
  return {
    id: overrides.id,
    kind: overrides.kind ?? [symbolKind("Function", "f")],
    name: overrides.name,
    file: overrides.file,
    doc: overrides.doc ?? "",
    url: overrides.url,
    deprecated: overrides.deprecated ?? false,
  };
}

Deno.test("splitPackageName()", () => {
  assertEquals(splitPackageName("@foo/bar"), ["foo", "bar"]);
});

Deno.test("fetchSymbols() normalizes symbol kinds", async () => {
  const fetchStub = stub(
    globalThis,
    "fetch",
    () =>
      Promise.resolve(
        new Response(JSON.stringify({
          nodes: [
            symbol({
              id: "namespace_map",
              kind: [
                symbolKind("Function", "f"),
                symbolKind("Function", "f"),
                symbolKind("Function", "f"),
              ],
              name: "map",
              file: ".",
              url: "/@scope/pkg@1.0.0/doc/~/map",
            }),
          ],
        })),
      ),
  );
  try {
    const symbols = await fetchSymbols("@scope/pkg", "1.0.0");
    assertEquals(fetchStub.calls.length, 1);
    assertEquals(symbols, [
      symbol({
        id: "namespace_map",
        kind: [symbolKind("Function", "f")],
        name: "map",
        file: ".",
        url: "/@scope/pkg@1.0.0/doc/~/map",
      }),
    ]);
  } finally {
    fetchStub.restore();
  }
});

Deno.test("fetchIndex() prefers canonical root documentation entries", async () => {
  const fetchStub = stub(
    globalThis,
    "fetch",
    () =>
      Promise.resolve(
        new Response(JSON.stringify({
          nodes: [
            symbol({
              id: "namespace_range",
              kind: [symbolKind("Class", "c"), symbolKind("Class", "c")],
              name: "Range",
              file: "range",
              url: "/@hongminhee/aitertools@0.6.0/doc/range/~/Range",
            }),
            symbol({
              id: "namespace_range",
              kind: [symbolKind("Class", "c")],
              name: "Range",
              file: ".",
              url: "/@hongminhee/aitertools@0.6.0/doc/~/Range",
            }),
            symbol({
              id: "namespace_map",
              kind: [symbolKind("Function", "f"), symbolKind("Function", "f")],
              name: "map",
              file: "map",
              url: "/@hongminhee/aitertools@0.6.0/doc/map/~/map",
            }),
            symbol({
              id: "namespace_map",
              kind: [symbolKind("Function", "f")],
              name: "map",
              file: ".",
              url: "/@hongminhee/aitertools@0.6.0/doc/~/map",
            }),
            symbol({
              id: "namespace_range",
              kind: [symbolKind("Method", "m")],
              name: "Range.prototype.at",
              file: "range",
              url:
                "/@hongminhee/aitertools@0.6.0/doc/range/~/Range.prototype.at",
            }),
            symbol({
              id: "namespace_range",
              kind: [symbolKind("Method", "m")],
              name: "Range.prototype.at",
              file: ".",
              url: "/@hongminhee/aitertools@0.6.0/doc/~/Range.prototype.at",
            }),
          ],
        })),
      ),
  );
  try {
    const index = await fetchIndex("@hongminhee/aitertools", "0.6.0");

    assertEquals(fetchStub.calls.length, 1);
    assertEquals(
      index["Range"]?.url,
      "https://jsr.io/@hongminhee/aitertools@0.6.0/doc/~/Range",
    );
    assertEquals(
      index["new Range()"]?.url,
      "https://jsr.io/@hongminhee/aitertools@0.6.0/doc/~/Range#constructors",
    );
    assertEquals(
      index["map()"]?.url,
      "https://jsr.io/@hongminhee/aitertools@0.6.0/doc/~/map",
    );
    assertEquals(
      index["Range.at()"]?.url,
      "https://jsr.io/@hongminhee/aitertools@0.6.0/doc/~/Range.prototype.at",
    );
    assertEquals(index["~Range.at()"]?.label, "at()");
    assertEquals(index["Range.at"]?.label, "Range.at");
    assertEquals(index["~Range.at"]?.label, "at");
  } finally {
    fetchStub.restore();
  }
});

Deno.test("fetchSymbols() live smoke test", async () => {
  const symbols = await fetchSymbols("@fedify/fedify", "1.1.2");
  assert(symbols.length > 0);
  for (const symbol of symbols.slice(0, 10)) {
    assert(symbol.kind.length > 0);
    assertMatch(symbol.url, /^\/@fedify\/fedify@1\.1\.2\/doc\//);
  }
});

Deno.test("fetchIndex() live smoke test", async () => {
  const index = await fetchIndex("@hongminhee/aitertools", "0.6.0");
  assertEquals(
    index["Range"]?.url,
    "https://jsr.io/@hongminhee/aitertools@0.6.0/doc/~/Range",
  );
  assertEquals(
    index["new Range()"]?.url,
    "https://jsr.io/@hongminhee/aitertools@0.6.0/doc/~/Range#constructors",
  );
  assertEquals(
    index["Range.at()"]?.url,
    "https://jsr.io/@hongminhee/aitertools@0.6.0/doc/~/Range.prototype.at",
  );
  assertEquals(index["~Range.at()"]?.label, "at()");
  assertEquals(
    index["take()"]?.url,
    "https://jsr.io/@hongminhee/aitertools@0.6.0/doc/~/take",
  );
});

Deno.test("fetchLatestVersion() returns a stable semver by default", async () => {
  const version = await fetchLatestVersion("@luca/pi");
  assert(version != null);
  const semver = parse(version);
  assertEquals(semver.prerelease?.length ?? 0, 0);
});

// cSpell: ignore fedify hongminhee aitertools luca
