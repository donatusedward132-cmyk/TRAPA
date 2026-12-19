import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const scope = "https://example.test/TRAPA/";
const store = new Map();
const handlers = new Map();
const calls = { skipWaiting: 0, claim: 0 };
const shownNotifications = [];
const openedWindows = [];
const windowClients = [];
const cacheApi = {
  async open(name) {
    if (!store.has(name)) store.set(name, new Map());
    const bucket = store.get(name);
    return {
      async addAll(paths) { for (const path of paths) bucket.set(new URL(path, scope).href, new Response("shell")); },
      async put(request, response) { bucket.set(typeof request === "string" ? new URL(request, scope).href : request.url, response); },
      async match(request) { return bucket.get(typeof request === "string" ? new URL(request, scope).href : request.url); }
    };
  },
  async keys() { return [...store.keys()]; },
  async delete(name) { return store.delete(name); },
  async match(request) {
    const url = typeof request === "string" ? new URL(request, scope).href : request.url;
    for (const bucket of store.values()) if (bucket.has(url)) return bucket.get(url);
    return undefined;
  }
};
const self = {
  location: new URL(scope),
  registration: { scope, async showNotification(title, options) { shownNotifications.push({ title, options }); } },
  clients: {
    async claim() { calls.claim += 1; },
    async matchAll() { return windowClients; },
    async openWindow(url) { openedWindows.push(url); return { url }; }
  },
  async skipWaiting() { calls.skipWaiting += 1; },
  addEventListener(type, handler) { handlers.set(type, handler); }
};
vm.runInNewContext(source, { self, caches: cacheApi, URL, Response, fetch: globalThis.fetch, Promise, Set }, { filename: "sw.js" });
async function dispatch(type, event) {
  event.waits = [];
  event.waitUntil = promise => event.waits.push(Promise.resolve(promise));
  handlers.get(type)(event);
  await Promise.all(event.waits);
}

test("install caches the public business app shell and storefront builder", async () => {
  await dispatch("install", {});
  assert.equal(store.has("trapa-business-shell-v1"), true);
  const keys = [...store.get("trapa-business-shell-v1").keys()];
  assert.deepEqual(keys.sort(), [
    new URL("./", scope).href,
    new URL("./index.html", scope).href,
    new URL("./store-builder.html", scope).href,
    new URL("./account.html", scope).href,
    new URL("./storefront.html", scope).href,
    new URL("./orders.html", scope).href,
    new URL("./business-starter-kit.html", scope).href,
    new URL("./invoice-maker.html", scope).href,
    new URL("./business-profit-calculator.html", scope).href,
    new URL("./scripts/profit-calculator.js", scope).href,
    new URL("./break-even-calculator.html", scope).href,
    new URL("./scripts/break-even-calculator.js", scope).href,
    new URL("./downloads/business-starter-kit/business-launch-checklist.csv", scope).href,
    new URL("./downloads/business-starter-kit/daily-cashbook.csv", scope).href,
    new URL("./manifest.webmanifest", scope).href,
    new URL("./icon.svg", scope).href
  ].sort());
  assert.equal(calls.skipWaiting, 1);
});

test("activation removes older TRAPA shell caches", async () => {
  store.set("trapa-shell-v5", new Map());
  store.set("unrelated-cache", new Map());
  await dispatch("activate", {});
  assert.equal(store.has("trapa-shell-v5"), false);
  assert.equal(store.has("trapa-business-shell-v1"), true);
  assert.equal(store.has("unrelated-cache"), true);
  assert.equal(calls.claim, 1);
});

test("API and arbitrary same-origin requests are not intercepted", () => {
  for (const url of ["https://api.example.test/api/solve", new URL("./private-user-data.json", scope).href]) {
    let intercepted = false;
    handlers.get("fetch")({ request: new Request(url), respondWith() { intercepted = true; }, waitUntil() {} });
    assert.equal(intercepted, false, url);
  }
});

test("non-GET requests are never intercepted", () => {
  let intercepted = false;
  handlers.get("fetch")({ request: new Request(new URL("./index.html", scope), { method: "POST" }), respondWith() { intercepted = true; }, waitUntil() {} });
  assert.equal(intercepted, false);
});

test("only fixed app-shell assets use the cache-first asset handler", async () => {
  const request = new Request(new URL("./store-builder.html", scope));
  let responsePromise;
  handlers.get("fetch")({ request, respondWith(promise) { responsePromise = Promise.resolve(promise); }, waitUntil(promise) { Promise.resolve(promise).catch(() => {}); } });
  assert.ok(responsePromise);
  const response = await responsePromise;
  assert.equal(await response.text(), "shell");

  const kitRequest = new Request(new URL("./business-starter-kit.html", scope));
  let kitResponsePromise;
  handlers.get("fetch")({ request: kitRequest, respondWith(promise) { kitResponsePromise = Promise.resolve(promise); }, waitUntil(promise) { Promise.resolve(promise).catch(() => {}); } });
  assert.ok(kitResponsePromise);
  const kitResponse = await kitResponsePromise;
  assert.equal(await kitResponse.text(), "shell");

  const calculatorRequest = new Request(new URL("./business-profit-calculator.html", scope));
  let calculatorResponsePromise;
  handlers.get("fetch")({ request: calculatorRequest, respondWith(promise) { calculatorResponsePromise = Promise.resolve(promise); }, waitUntil(promise) { Promise.resolve(promise).catch(() => {}); } });
  assert.ok(calculatorResponsePromise);
  const calculatorResponse = await calculatorResponsePromise;
  assert.equal(await calculatorResponse.text(), "shell");

  const breakEvenRequest = new Request(new URL("./break-even-calculator.html", scope));
  let breakEvenResponsePromise;
  handlers.get("fetch")({ request: breakEvenRequest, respondWith(promise) { breakEvenResponsePromise = Promise.resolve(promise); }, waitUntil(promise) { Promise.resolve(promise).catch(() => {}); } });
  assert.ok(breakEvenResponsePromise);
  const breakEvenResponse = await breakEvenResponsePromise;
  assert.equal(await breakEvenResponse.text(), "shell");

  const breakEvenLogicRequest = new Request(new URL("./scripts/break-even-calculator.js", scope));
  let breakEvenLogicResponsePromise;
  handlers.get("fetch")({ request: breakEvenLogicRequest, respondWith(promise) { breakEvenLogicResponsePromise = Promise.resolve(promise); }, waitUntil(promise) { Promise.resolve(promise).catch(() => {}); } });
  assert.ok(breakEvenLogicResponsePromise);
  const breakEvenLogicResponse = await breakEvenLogicResponsePromise;
  assert.equal(await breakEvenLogicResponse.text(), "shell");

  const invoiceRequest = new Request(new URL("./invoice-maker.html", scope));
  let invoiceResponsePromise;
  handlers.get("fetch")({ request: invoiceRequest, respondWith(promise) { invoiceResponsePromise = Promise.resolve(promise); }, waitUntil(promise) { Promise.resolve(promise).catch(() => {}); } });
  assert.ok(invoiceResponsePromise);
  const invoiceResponse = await invoiceResponsePromise;
  assert.equal(await invoiceResponse.text(), "shell");
});

test("push notifications sanitize content and keep navigation inside the app scope", async () => {
  const event = { data: { json: () => ({ title: "<script>bad</script> TRAPA sign-in", body: "A sign-in was requested. Open TRAPA to continue.", url: "https://attacker.example/phishing", tag: "sign in!!" }) } };
  await dispatch("push", event);
  const notification = shownNotifications.at(-1);
  assert.equal(notification.title.length <= 60, true);
  assert.equal(notification.options.body.length <= 180, true);
  assert.equal(notification.options.data.url, scope);
  assert.equal(notification.options.tag, "signin");
  assert.equal(notification.options.renotify, false);
});

test("push notifications use a safe default for malformed payloads", async () => {
  await dispatch("push", { data: { json() { throw new Error("invalid payload"); } } });
  const notification = shownNotifications.at(-1);
  assert.equal(notification.title, "TRAPA notification");
  assert.equal(notification.options.data.url, scope);
});

test("notification click opens only a same-origin URL within the app scope", async () => {
  const event = { notification: { data: { url: "https://attacker.example/login" }, close() { this.closed = true; } } };
  await dispatch("notificationclick", event);
  assert.equal(event.notification.closed, true);
  assert.equal(openedWindows.at(-1), scope);
});
