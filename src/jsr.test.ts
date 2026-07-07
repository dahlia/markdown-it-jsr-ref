import { assertEquals } from "@std/assert";
import { parse } from "@std/semver";
import { stub } from "@std/testing/mock";
import {
  fetchIndex,
  fetchIndexWithVersion,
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

Deno.test("fetchSymbols() falls back to JSR docs-latest version", async () => {
  const urls: string[] = [];
  const stableSymbol = symbol({
    id: "namespace_followeventhandler",
    kind: [symbolKind("TypeAlias", "T", "Type Alias")],
    name: "FollowEventHandler",
    file: ".",
    doc: "An event handler for a follow request to the bot.",
    url: "/@fedify/botkit@0.4.4/doc/~/FollowEventHandler",
  });
  const fetchStub = stub(
    globalThis,
    "fetch",
    (input: string | URL | Request) => {
      const url = input.toString();
      urls.push(url);
      if (url.endsWith("/0.5.0-dev.298%2Ba8b6a5fd/docs/search")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              code: "docsOnlyForLatestVersion",
              message:
                "Documentation is only available for the latest version of a package.",
            }),
            { status: 404, statusText: "Not Found" },
          ),
        );
      }
      if (url === "https://jsr.io/@fedify/botkit/meta.json") {
        return Promise.resolve(
          new Response(JSON.stringify({ latest: "0.4.4", versions: {} })),
        );
      }
      if (url.endsWith("/0.4.4/docs/search")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ kind: "search", nodes: [stableSymbol] }),
          ),
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    },
  );
  try {
    const symbols = await fetchSymbols(
      "@fedify/botkit",
      "0.5.0-dev.298+a8b6a5fd",
    );
    assertEquals(symbols, [stableSymbol]);
    assertEquals(urls, [
      "https://jsr.io/api/scopes/fedify/packages/botkit/versions/0.5.0-dev.298%2Ba8b6a5fd/docs/search",
      "https://jsr.io/@fedify/botkit/meta.json",
      "https://jsr.io/api/scopes/fedify/packages/botkit/versions/0.4.4/docs/search",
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
    assertEquals(index["map"]?.label, "map()");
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

Deno.test("fetchIndexWithVersion() returns fallback docs version", async () => {
  const stableSymbol = symbol({
    id: "namespace_followeventhandler",
    kind: [symbolKind("TypeAlias", "T", "Type Alias")],
    name: "FollowEventHandler",
    file: ".",
    doc: "An event handler for a follow request to the bot.",
    url: "/@fedify/botkit@0.4.4/doc/~/FollowEventHandler",
  });
  const fetchStub = stub(
    globalThis,
    "fetch",
    (input: string | URL | Request) => {
      const url = input.toString();
      if (url.endsWith("/0.5.0-dev.298%2Ba8b6a5fd/docs/search")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              code: "docsOnlyForLatestVersion",
              message:
                "Documentation is only available for the latest version of a package.",
            }),
            { status: 404, statusText: "Not Found" },
          ),
        );
      }
      if (url === "https://jsr.io/@fedify/botkit/meta.json") {
        return Promise.resolve(
          new Response(JSON.stringify({ latest: "0.4.4", versions: {} })),
        );
      }
      if (url.endsWith("/0.4.4/docs/search")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ kind: "search", nodes: [stableSymbol] }),
          ),
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    },
  );
  try {
    const result = await fetchIndexWithVersion(
      "@fedify/botkit",
      "0.5.0-dev.298+a8b6a5fd",
    );
    assertEquals(result.version, "0.4.4");
    assertEquals(
      result.index.FollowEventHandler.url,
      "https://jsr.io/@fedify/botkit@0.4.4/doc/~/FollowEventHandler",
    );
  } finally {
    fetchStub.restore();
  }
});

Deno.test("fetchLatestVersion() returns a stable semver by default", async () => {
  const fetchStub = stub(
    globalThis,
    "fetch",
    () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            versions: {
              "1.0.0": {},
              "1.2.0": {},
              "1.3.0-dev.1": {},
              "2.0.0": { yanked: true },
            },
          }),
        ),
      ),
  );
  try {
    const version = await fetchLatestVersion("@luca/pi");
    assertEquals(version, "1.2.0");
    if (version == null) throw new Error("Expected a version.");
    const semver = parse(version);
    assertEquals(semver.prerelease?.length ?? 0, 0);
  } finally {
    fetchStub.restore();
  }
});

// cSpell: ignore fedify hongminhee aitertools luca
