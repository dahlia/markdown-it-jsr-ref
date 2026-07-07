import { assertEquals } from "@std/assert/equals";
import { assertSnapshot } from "@std/testing/snapshot";
import MarkdownIt from "markdown-it";
import { jsrRef } from "./plugin.ts";

const text = `\
- \`foo\`
- \`Range\`
- \`new Range()\`
- \`Range.at()\`
- \`Range.at\`
- \`~Range.at()\`
- \`~Range.at\`
- \`take()\`
- \`take\`
- [code already inside a link: \`Range\`](test.html)
`;

const text2 = `
- \`foo\`
- \`Federation\`
- \`new MemoryKvStore()\`
- \`Federation.fetch()\`
- \`Federation.fetch\`
- \`configure()\`
- \`configure\`
- \`Logger\`
- \`Logger.with()\`
- \`Logger.with\`
`;

Deno.test("jsrRef()", async (t) => {
  const originalFetch = globalThis.fetch;
  const cachePath = await Deno.makeTempFile();
  const cachePath2 = await Deno.makeTempFile();
  const cachePath3 = await Deno.makeTempFile();
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = input.toString();
    if (url.endsWith("/0.6.0/docs/search")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            kind: "search",
            nodes: [
              {
                id: "namespace_Range",
                kind: [{ kind: "Class", char: "c", title: "Class" }],
                name: "Range",
                file: ".",
                doc: "An immutable sequence of numbers.",
                url: "/@hongminhee/aitertools@0.6.0/doc/~/Range",
                deprecated: false,
              },
              {
                id: "namespace_Range",
                kind: [{ kind: "Method", char: "m", title: "Method" }],
                name: "Range.prototype.at",
                file: ".",
                doc: "Returns the element at the specified index.",
                url: "/@hongminhee/aitertools@0.6.0/doc/~/Range.prototype.at",
                deprecated: false,
              },
              {
                id: "namespace_take",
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
    if (url.endsWith("/1.4.5/docs/search")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            kind: "search",
            nodes: [
              {
                id: "namespace_Federation",
                kind: [{ kind: "Class", char: "c", title: "Class" }],
                name: "Federation",
                file: "federation",
                doc: "Represents a federation.",
                url: "/@fedify/fedify@1.4.5/doc/federation/~/Federation",
                deprecated: false,
              },
              {
                id: "namespace_MemoryKvStore",
                kind: [{ kind: "Class", char: "c", title: "Class" }],
                name: "MemoryKvStore",
                file: "federation",
                doc: "An in-memory key-value store.",
                url: "/@fedify/fedify@1.4.5/doc/federation/~/MemoryKvStore",
                deprecated: false,
              },
              {
                id: "namespace_Federation",
                kind: [{ kind: "Method", char: "m", title: "Method" }],
                name: "Federation.fetch",
                file: ".",
                doc: "Fetches a request.",
                url: "/@fedify/fedify@1.4.5/doc/~/Federation.fetch",
                deprecated: false,
              },
            ],
          }),
        ),
      );
    }
    if (url.endsWith("/0.8.2/docs/search")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            kind: "search",
            nodes: [
              {
                id: "namespace_configure",
                kind: [{ kind: "Function", char: "f", title: "Function" }],
                name: "configure",
                file: ".",
                doc: "Configures logging.",
                url: "/@logtape/logtape@0.8.2/doc/~/configure",
                deprecated: false,
              },
              {
                id: "namespace_Logger",
                kind: [{ kind: "Class", char: "c", title: "Class" }],
                name: "Logger",
                file: ".",
                doc: "A logger.",
                url: "/@logtape/logtape@0.8.2/doc/~/Logger",
                deprecated: false,
              },
              {
                id: "namespace_Logger",
                kind: [{ kind: "Method", char: "m", title: "Method" }],
                name: "Logger.with",
                file: ".",
                doc: "Returns a logger with context.",
                url: "/@logtape/logtape@0.8.2/doc/~/Logger.with",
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
    const md = new MarkdownIt();
    md.use(
      await jsrRef({
        package: "@hongminhee/aitertools",
        version: "0.6.0",
      }),
    );
    const rendered = md.render(text);
    await assertSnapshot(t, rendered);

    const md2 = new MarkdownIt();
    md2.use(
      await jsrRef({
        package: "@hongminhee/aitertools",
        version: "0.6.0",
        cachePath,
      }),
    );
    const rendered2 = md2.render(text);
    assertEquals(rendered, rendered2);

    const md3 = new MarkdownIt();
    md3.use(
      await jsrRef({
        package: "@fedify/fedify",
        version: "1.4.5",
        cachePath: cachePath2,
      }),
    );
    md3.use(
      await jsrRef({
        package: "@logtape/logtape",
        version: "0.8.2",
        cachePath: cachePath3,
      }),
    );
    const rendered3 = md3.render(text2);
    await assertSnapshot(t, rendered3);
  } finally {
    globalThis.fetch = originalFetch;
    await Deno.remove(cachePath);
    await Deno.remove(cachePath2);
    await Deno.remove(cachePath3);
  }
});

Deno.test("jsrRef() caches fallback docs version", async () => {
  const originalFetch = globalThis.fetch;
  const cachePath = await Deno.makeTempFile();
  let docsSearchCalls = 0;
  const stableSymbol = {
    id: "namespace_followeventhandler",
    kind: [{ kind: "TypeAlias", char: "T", title: "Type Alias" }],
    name: "FollowEventHandler",
    file: ".",
    doc: "An event handler for a follow request to the bot.",
    url: "/@fedify/botkit@0.4.4/doc/~/FollowEventHandler",
    deprecated: false,
  };
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = input.toString();
    if (url === "https://jsr.io/@fedify/botkit/meta.json") {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            latest: "0.4.4",
            versions: {
              "0.4.4": {},
              "0.5.0-dev.298+a8b6a5fd": {},
            },
          }),
        ),
      );
    }
    if (url.endsWith("/0.5.0-dev.298%2Ba8b6a5fd/docs/search")) {
      docsSearchCalls++;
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
    if (url.endsWith("/0.4.4/docs/search")) {
      docsSearchCalls++;
      return Promise.resolve(
        new Response(
          JSON.stringify({ kind: "search", nodes: [stableSymbol] }),
        ),
      );
    }
    return Promise.reject(new Error(`Unexpected URL: ${url}`));
  }) as typeof fetch;
  try {
    await jsrRef({
      package: "@fedify/botkit",
      version: "unstable",
      cachePath,
    });
    await jsrRef({
      package: "@fedify/botkit",
      version: "unstable",
      cachePath,
    });
    const cache = JSON.parse(await Deno.readTextFile(cachePath));
    assertEquals(cache.cacheVersion, 3);
    assertEquals(cache.package, "@fedify/botkit");
    assertEquals(cache.version, "0.5.0-dev.298+a8b6a5fd");
    assertEquals(cache.docsVersion, "0.4.4");
    assertEquals(docsSearchCalls, 2);
    assertEquals(
      cache.index.FollowEventHandler.url,
      "https://jsr.io/@fedify/botkit@0.4.4/doc/~/FollowEventHandler",
    );
  } finally {
    globalThis.fetch = originalFetch;
    await Deno.remove(cachePath);
  }
});

Deno.test("jsrRef() ignores stale cache versions", async () => {
  const originalFetch = globalThis.fetch;
  const cachePath = await Deno.makeTempFile();
  let docsSearchCalls = 0;
  await Deno.writeTextFile(
    cachePath,
    JSON.stringify({
      cacheVersion: 2,
      package: "@logtape/logtape",
      version: "0.8.2",
      docsVersion: "0.8.2",
      index: {
        configure: {
          label: "configure",
          url: "https://example.com/stale",
        },
      },
    }),
  );
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = input.toString();
    if (url.endsWith("/0.8.2/docs/search")) {
      docsSearchCalls++;
      return Promise.resolve(
        new Response(
          JSON.stringify({
            kind: "search",
            nodes: [
              {
                id: "namespace_configure",
                kind: [{ kind: "Function", char: "f", title: "Function" }],
                name: "configure",
                file: ".",
                doc: "Configures logging.",
                url: "/@logtape/logtape@0.8.2/doc/~/configure",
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
    const md = new MarkdownIt();
    md.use(
      await jsrRef({
        package: "@logtape/logtape",
        version: "0.8.2",
        cachePath,
      }),
    );
    assertEquals(
      md.render("`configure`"),
      '<p><a href="https://jsr.io/@logtape/logtape@0.8.2/doc/~/configure"><code>configure()</code></a></p>\n',
    );
    const cache = JSON.parse(await Deno.readTextFile(cachePath));
    assertEquals(cache.cacheVersion, 3);
    assertEquals(docsSearchCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    await Deno.remove(cachePath);
  }
});

// cSpell: ignore hongminhee aitertools botkit
