import { assertEquals } from "@std/assert/equals";
import {
  fetchIndex,
  fetchIndexWithVersion,
  fetchLatestVersion,
  fetchSymbols,
  splitPackageName,
} from "./jsr.ts";

Deno.test("splitPackageName()", () => {
  assertEquals(splitPackageName("@foo/bar"), ["foo", "bar"]);
});

Deno.test("fetchSymbols()", async () => {
  const originalFetch = globalThis.fetch;
  const symbol = {
    kind: [{ kind: "Function", char: "f", title: "Function" }],
    name: "take",
    file: ".",
    doc: "Takes elements from an async iterable.",
    url: "/@hongminhee/aitertools@0.6.0/doc/~/take",
    deprecated: false,
  };
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = input.toString();
    if (url.endsWith("/0.6.0/docs/search")) {
      return Promise.resolve(
        new Response(JSON.stringify({ kind: "search", nodes: [symbol] })),
      );
    }
    return Promise.reject(new Error(`Unexpected URL: ${url}`));
  }) as typeof fetch;
  try {
    const symbols = await fetchSymbols(
      "@hongminhee/aitertools",
      "0.6.0",
    );
    assertEquals(symbols, [symbol]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("fetchSymbols() falls back to JSR docs-latest version", async () => {
  const originalFetch = globalThis.fetch;
  const urls: string[] = [];
  const stableSymbol = {
    kind: [{ kind: "TypeAlias", char: "T", title: "Type Alias" }],
    name: "FollowEventHandler",
    file: ".",
    doc: "An event handler for a follow request to the bot.",
    url: "/@fedify/botkit@0.4.4/doc/~/FollowEventHandler",
    deprecated: false,
  };
  globalThis.fetch = ((input: string | URL | Request) => {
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
        new Response(
          JSON.stringify({
            scope: "fedify",
            name: "botkit",
            latest: "0.4.4",
            versions: {},
          }),
        ),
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
  }) as typeof fetch;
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
    globalThis.fetch = originalFetch;
  }
});

Deno.test("fetchIndexWithVersion() returns fallback docs version", async () => {
  const originalFetch = globalThis.fetch;
  const stableSymbol = {
    kind: [{ kind: "TypeAlias", char: "T", title: "Type Alias" }],
    name: "FollowEventHandler",
    file: ".",
    doc: "An event handler for a follow request to the bot.",
    url: "/@fedify/botkit@0.4.4/doc/~/FollowEventHandler",
    deprecated: false,
  };
  globalThis.fetch = ((input: string | URL | Request) => {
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
  }) as typeof fetch;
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
    globalThis.fetch = originalFetch;
  }
});

Deno.test("fetchIndex()", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = input.toString();
    if (url.endsWith("/0.6.0/docs/search")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            kind: "search",
            nodes: [
              {
                kind: [{ kind: "Class", char: "c", title: "Class" }],
                name: "Range",
                file: ".",
                doc: "An immutable sequence of numbers.",
                url: "/@hongminhee/aitertools@0.6.0/doc/~/Range",
                deprecated: false,
              },
              {
                kind: [{ kind: "Method", char: "m", title: "Method" }],
                name: "Range.prototype.at",
                file: ".",
                doc: "Returns the element at the specified index.",
                url: "/@hongminhee/aitertools@0.6.0/doc/~/Range.prototype.at",
                deprecated: false,
              },
              {
                kind: [{ kind: "Function", char: "f", title: "Function" }],
                name: "take",
                file: ".",
                doc: "Takes elements from an async iterable.",
                url: "/@hongminhee/aitertools@0.6.0/doc/~/take",
                deprecated: false,
              },
            ],
          }),
        ),
      );
    }
    return Promise.reject(new Error(`Unexpected URL: ${url}`));
  }) as typeof fetch;
  try {
    const index = await fetchIndex(
      "@hongminhee/aitertools",
      "0.6.0",
    );
    assertEquals(
      index.Range.url,
      "https://jsr.io/@hongminhee/aitertools@0.6.0/doc/~/Range",
    );
    assertEquals(
      index["new Range"].url,
      "https://jsr.io/@hongminhee/aitertools@0.6.0/doc/~/Range#constructors",
    );
    assertEquals(index["Range.at()"].label, "Range.at()");
    assertEquals(index["~Range.at"].label, "at");
    assertEquals(index["take()"].label, "take()");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("fetchLatestVersion()", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = input.toString();
    if (url === "https://jsr.io/@luca/pi/meta.json") {
      return Promise.resolve(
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
      );
    }
    return Promise.reject(new Error(`Unexpected URL: ${url}`));
  }) as typeof fetch;
  try {
    const v = await fetchLatestVersion("@luca/pi");
    assertEquals(v, "1.2.0");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// cSpell: ignore fedify hongminhee aitertools luca
