import { assertEquals } from "@std/assert/equals";
import { assertSnapshot } from "@std/testing/snapshot";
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

Deno.test("fetchSymbols()", async (t) => {
  const symbols = await fetchSymbols(
    "@fedify/fedify",
    "1.1.2",
  );
  await assertSnapshot(t, symbols);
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

Deno.test("fetchIndex()", async (t) => {
  const index = await fetchIndex(
    "@hongminhee/aitertools",
    "0.6.0",
  );
  await assertSnapshot(t, index);
});

Deno.test("fetchLatestVersion()", async () => {
  const v = await fetchLatestVersion("@luca/pi");
  assertEquals(v, "1.2.0");
});

// cSpell: ignore fedify hongminhee aitertools luca
