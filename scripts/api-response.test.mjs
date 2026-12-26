import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

const html = readFileSync(new URL("../marketplace.html", import.meta.url), "utf8");
const match = html.match(/async function readMarketplaceJson\(response,maxBytes=20000\)\{[\s\S]*?\n\}\n(?=const form)/);
if (!match) throw new Error("Could not find the production readMarketplaceJson helper in marketplace.html");
const readMarketplaceJson = runInNewContext("(" + match[0] + ")", { TextDecoder, Uint8Array, JSON, Error });

function streamedResponse(chunks) {
  let index = 0;
  let cancelled = false;
  let released = false;
  return {
    response: {
      body: {
        getReader() {
          return {
            async read() {
              if (index >= chunks.length) return { done: true };
              return { done: false, value: chunks[index++] };
            },
            async cancel() { cancelled = true; },
            releaseLock() { released = true; },
          };
        },
      },
    },
    state: () => ({ cancelled, released }),
  };
}

test("parses a normal streamed marketplace JSON response", async () => {
  const bytes = new TextEncoder().encode('{"businesses":[{"business_name":"Example Shop"}]}');
  const stream = streamedResponse([bytes.slice(0, 12), bytes.slice(12)]);
  assert.deepEqual(JSON.parse(JSON.stringify(await readMarketplaceJson(stream.response))), {
    businesses: [{ business_name: "Example Shop" }],
  });
  assert.deepEqual(stream.state(), { cancelled: false, released: true });
});

test("cancels an oversized marketplace response before parsing it", async () => {
  const stream = streamedResponse([new Uint8Array(9)]);
  await assert.rejects(readMarketplaceJson(stream.response, 8), /too large to process safely/);
  assert.deepEqual(stream.state(), { cancelled: true, released: true });
});

test("fails closed when streaming is unavailable without reading the full body", async () => {
  let textCalled = false;
  const response = {
    body: null,
    async text() { textCalled = true; return '{"unsafe":"unbounded"}'; },
  };
  await assert.rejects(readMarketplaceJson(response), /could not be safely processed/);
  assert.equal(textCalled, false);
});

test("returns an empty object for invalid JSON", async () => {
  const stream = streamedResponse([new TextEncoder().encode("not-json")]);
  assert.equal(JSON.stringify(await readMarketplaceJson(stream.response)), "{}");
});

test("releases the stream lock when reading fails", async () => {
  let released = false;
  const response = {
    body: {
      getReader() {
        return {
          async read() { throw new Error("stream interrupted"); },
          async cancel() {},
          releaseLock() { released = true; },
        };
      },
    },
  };
  await assert.rejects(readMarketplaceJson(response), /stream interrupted/);
  assert.equal(released, true);
});

test("keeps the size-limit error safe when stream cancellation fails", async () => {
  let released = false;
  const response = {
    body: {
      getReader() {
        return {
          async read() { return { done: false, value: new Uint8Array(9) }; },
          async cancel() { throw new Error("cancel failed"); },
          releaseLock() { released = true; },
        };
      },
    },
  };
  await assert.rejects(readMarketplaceJson(response, 8), /too large to process safely/);
  assert.equal(released, true);
});
