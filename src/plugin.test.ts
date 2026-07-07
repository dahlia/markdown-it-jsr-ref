import { assertEquals } from "@std/assert/equals";
import { assertSnapshot } from "@std/testing/snapshot";
import MarkdownIt from "markdown-it";
import { jsrRef } from "./plugin.ts";

const text = `\
- \`foo\`
- \`Range\`
- \`new Range()\`
- \`Range.at()\`
- \`~Range.at()\`
- \`take()\`
- [code already inside a link: \`Range\`](test.html)
`;

const text2 = `
- \`foo\`
- \`Federation\`
- \`new MemoryKvStore()\`
- \`Federation.fetch()\`
- \`configure()\`
- \`Logger\`
- \`Logger.with()\`
`;

Deno.test("jsrRef()", async (t) => {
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
      cachePath: ".jsr-cache.json",
    }),
  );
  const rendered2 = md.render(text);
  assertEquals(rendered, rendered2);

  const md3 = new MarkdownIt();
  md3.use(
    await jsrRef({
      package: "@fedify/fedify",
      version: "1.4.5",
      cachePath: ".jsr-cache2.json",
    }),
  );
  md3.use(
    await jsrRef({
      package: "@logtape/logtape",
      version: "0.8.2",
      cachePath: ".jsr-cache3.json",
    }),
  );
  const rendered3 = md3.render(text2);
  await assertSnapshot(t, rendered3);
});

Deno.test("jsrRef() caches fallback docs version", async () => {
  const originalFetch = globalThis.fetch;
  const cachePath = await Deno.makeTempFile();
  let docsSearchCalls = 0;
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
    assertEquals(cache.cacheVersion, 2);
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

// cSpell: ignore hongminhee aitertools botkit
