import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const match = html.match(/async function readApiJson\(response,maxBytes=20000\)\{[\s\S]*?\n\}\n(?=askAiButton\.addEventListener)/);
if (!match) {
  throw new Error("Could not find the production readApiJson helper in index.html");
}
const readApiJson = runInNewContext("(" + match[0] + ")", {
  TextDecoder,
  Uint8Array,
  JSON,
  Error,
});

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

test("parses a normal streamed JSON response", async () => {
  const bytes = new TextEncoder().encode('{"answer":"Safe result"}');
  const stream = streamedResponse([bytes.slice(0, 8), bytes.slice(8)]);
  assert.equal(JSON.stringify(await readApiJson(stream.response)), JSON.stringify({ answer: "Safe result" }));
  assert.deepEqual(stream.state(), { cancelled: false, released: true });
});

test("cancels an oversized response before parsing it", async () => {
  const stream = streamedResponse([new Uint8Array(9)]);
  await assert.rejects(
    readApiJson(stream.response, 8),
    /too large to process safely/,
  );
  assert.deepEqual(stream.state(), { cancelled: true, released: true });
});

test("fails closed when streaming is unavailable without reading the full body", async () => {
  let textCalled = false;
  const response = {
    body: null,
    async text() {
      textCalled = true;
      return '{"unsafe":"unbounded"}';
    },
  };
  await assert.rejects(readApiJson(response), /could not be safely processed/);
  assert.equal(textCalled, false);
});

test("returns an empty object for invalid JSON", async () => {
  const stream = streamedResponse([new TextEncoder().encode("not-json")]);
  assert.equal(JSON.stringify(await readApiJson(stream.response)), "{}");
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
  await assert.rejects(readApiJson(response), /stream interrupted/);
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
  await assert.rejects(
    readApiJson(response, 8),
    /too large to process safely/,
  );
  assert.equal(released, true);
});
