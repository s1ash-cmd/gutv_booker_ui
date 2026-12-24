const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { after, test } = require("node:test");
const vm = require("node:vm");
const { deferred } = require("./helpers/hookHarness.cjs");

const root = path.resolve(__dirname, "..");
const compiled = mkdtempSync(path.join(tmpdir(), "gutv-query-cache-"));
after(() => rmSync(compiled, { recursive: true, force: true }));

const config = path.join(compiled, "tsconfig.json");
writeFileSync(
  config,
  JSON.stringify({
    compilerOptions: {
      target: "ES2022",
      module: "Node16",
      moduleResolution: "Node16",
      lib: ["ES2022", "DOM"],
      strict: true,
      skipLibCheck: true,
      typeRoots: [path.join(root, "node_modules/@types")],
      types: ["node"],
      rootDir: path.join(root, "src"),
      outDir: compiled,
      paths: { "@/*": [path.join(root, "src/*")] },
    },
    files: [
      path.join(root, "src/lib/queryCache.ts"),
      path.join(root, "src/lib/dateFormat.ts"),
    ],
  }),
);
execFileSync(path.join(root, "node_modules/.bin/tsc"), ["-p", config], {
  cwd: root,
  stdio: "pipe",
});

function createMemoryStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
    keys() {
      return Array.from(store.keys());
    },
  };
}

function createCacheEnv({
  session: initialSession = { sessionId: "session-a", signedIn: true },
  sessionStorage = createMemoryStorage(),
  now: initialNow = 1_000_000,
} = {}) {
  let session = initialSession;
  let now = initialNow;
  const FakeDate = { now: () => now };
  const mod = { exports: {} };
  vm.runInNewContext(
    readFileSync(path.join(compiled, "lib/queryCache.js"), "utf8"),
    {
      module: mod,
      exports: mod.exports,
      window: { sessionStorage },
      Date: FakeDate,
      require(name) {
        if (name === "./authApi") return { readSession: () => session };
        throw new Error(`Unexpected dependency: ${name}`);
      },
    },
  );
  return {
    ...mod.exports,
    sessionStorage,
    setSession(next) {
      session = next;
    },
    advance(ms) {
      now += ms;
    },
  };
}

test("queryCache deduplicates concurrent requests, serves fresh hits, and honors force", async () => {
  const env = createCacheEnv();
  let fetches = 0;
  const first = deferred();
  const p1 = env.queryCache.getOrFetch(
    "equipment:catalog:true",
    () => {
      fetches++;
      return first.promise;
    },
    { ttlMs: 30_000 },
  );
  const p2 = env.queryCache.getOrFetch(
    "equipment:catalog:true",
    () => {
      fetches++;
      return Promise.resolve(["unexpected"]);
    },
    { ttlMs: 30_000 },
  );
  assert.equal(fetches, 1);
  assert.equal(p1, p2);
  first.resolve(["cam-1"]);
  assert.deepEqual(await p1, ["cam-1"]);

  // Fresh cache hit skips fetcher.
  const hit = await env.queryCache.getOrFetch(
    "equipment:catalog:true",
    () => {
      fetches++;
      return Promise.resolve(["cam-2"]);
    },
    { ttlMs: 30_000 },
  );
  assert.deepEqual(hit, ["cam-1"]);
  assert.equal(fetches, 1);

  // Explicit force bypasses fresh cache.
  const forced = await env.queryCache.getOrFetch(
    "equipment:catalog:true",
    () => {
      fetches++;
      return Promise.resolve(["cam-2"]);
    },
    { ttlMs: 30_000, force: true },
  );
  assert.deepEqual(forced, ["cam-2"]);
  assert.equal(fetches, 2);

  // Stale entry is still peekable for SWR while marked not fresh.
  env.advance(31_000);
  const stale = env.queryCache.peek("equipment:catalog:true");
  assert.deepEqual({ ...stale }, { data: ["cam-2"], fresh: false });
});

test("queryCache wipes cached data on session switch and ignores late responses from old session", async () => {
  const env = createCacheEnv();
  env.queryCache.set("dashboard:summary", { secret: "admin-a" }, 30_000);
  const oldRequest = deferred();
  const oldPromise = env.queryCache.getOrFetch(
    "equipment:catalog:true",
    () => oldRequest.promise,
    { ttlMs: 30_000 },
  );

  // User switches account / logs out while request is in flight.
  env.setSession({ sessionId: "session-b", signedIn: true });
  assert.equal(env.queryCache.peek("dashboard:summary"), null);

  oldRequest.resolve(["stale-account-data"]);
  await oldPromise;
  // Late response from session-a must not populate session-b's cache.
  assert.equal(env.queryCache.peek("equipment:catalog:true"), null);
});

test("prefix invalidation drops matching caches without clearing unrelated keys", () => {
  const env = createCacheEnv();
  env.queryCache.set("equipment:catalog:true", [1], 30_000, { persist: true });
  env.queryCache.set("booking:detail:42", { id: 42 }, 30_000);
  env.queryCache.set("calendar:week-1", [2], 30_000);
  env.queryCache.set("dashboard:summary", { ok: true }, 30_000);
  env.queryCache.set("users:detail:7", { id: 7 }, 30_000);
  env.queryCache.set("announcements:first", [3], 30_000);

  // Only explicitly persisted keys are written to sessionStorage.
  assert.deepEqual(env.sessionStorage.keys(), [
    "gutv-booker:qcache:equipment:catalog:true",
  ]);

  env.invalidateBookingCaches();
  assert.equal(env.queryCache.peek("booking:detail:42"), null);
  assert.equal(env.queryCache.peek("calendar:week-1"), null);
  assert.equal(env.queryCache.peek("dashboard:summary"), null);
  assert.notEqual(env.queryCache.peek("equipment:catalog:true"), null);
  assert.notEqual(env.queryCache.peek("users:detail:7"), null);
  assert.notEqual(env.queryCache.peek("announcements:first"), null);

  env.invalidateUserCaches();
  assert.equal(env.queryCache.peek("users:detail:7"), null);
  assert.notEqual(env.queryCache.peek("equipment:catalog:true"), null);

  env.invalidateEquipmentCaches();
  assert.equal(env.queryCache.peek("equipment:catalog:true"), null);
  assert.deepEqual(env.sessionStorage.keys(), []);
  assert.notEqual(env.queryCache.peek("announcements:first"), null);
});

test("queryCache hydrates persisted catalog across reloads as stale and wipes it on session change", async () => {
  const sharedStorage = createMemoryStorage();
  const firstTab = createCacheEnv({
    session: { sessionId: "session-a", signedIn: true },
    sessionStorage: sharedStorage,
    now: 1_000_000,
  });

  await firstTab.queryCache.getOrFetch(
    "equipment:catalog:true",
    async () => [{ id: 1, name: "Sony FX3" }],
    { ttlMs: 30_000, persist: true },
  );
  firstTab.queryCache.set("dashboard:summary", { secret: "admin" }, 30_000);
  assert.deepEqual(sharedStorage.keys(), [
    "gutv-booker:qcache:equipment:catalog:true",
  ]);

  // Simulate full reload in the same session: new in-memory cache, same sessionStorage.
  const reloadedTab = createCacheEnv({
    session: { sessionId: "session-a", signedIn: true },
    sessionStorage: sharedStorage,
    now: 1_005_000,
  });
  const hydrated = reloadedTab.queryCache.peek("equipment:catalog:true", {
    persist: true,
  });
  assert.deepEqual(JSON.parse(JSON.stringify(hydrated)), {
    data: [{ id: 1, name: "Sony FX3" }],
    fresh: false,
  });
  assert.equal(reloadedTab.queryCache.peek("dashboard:summary"), null);

  // Simulate reload after logout / switching to another account: old persisted entries are pruned.
  const switchedTab = createCacheEnv({
    session: { sessionId: "session-b", signedIn: false },
    sessionStorage: sharedStorage,
    now: 1_010_000,
  });
  assert.equal(
    switchedTab.queryCache.peek("equipment:catalog:true", { persist: true }),
    null,
  );
  assert.deepEqual(sharedStorage.keys(), []);
});

test("dateFormat rejects impossible dates and preserves exact Moscow UTC+3 conversions", () => {
  const dateFormat = require(path.join(compiled, "lib/dateFormat.js"));
  assert.equal(
    dateFormat.studioDatetimeLocalToUtcIso("2026-02-31T10:00"),
    null,
  );
  assert.equal(
    dateFormat.studioDatetimeLocalToUtcIso("2026-02-29T10:00"),
    null,
  );
  assert.equal(
    dateFormat.studioDatetimeLocalToUtcIso("2024-02-29T10:00"),
    "2024-02-29T07:00:00.000Z",
  );
  assert.equal(
    dateFormat.studioDatetimeLocalToUtcIso("2030-12-31T23:00"),
    "2030-12-31T20:00:00.000Z",
  );
  assert.equal(
    dateFormat.utcIsoToStudioDatetimeLocal("2030-12-31T20:00:00.000Z"),
    "2030-12-31T23:00",
  );
  const bounds = dateFormat.studioDayBoundsMs(new Date(2026, 11, 19));
  assert.equal(
    new Date(bounds.startMs).toISOString(),
    "2026-12-18T21:00:00.000Z",
  );
  assert.equal(bounds.endMs - bounds.startMs, 24 * 60 * 60 * 1000);
});
