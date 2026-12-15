const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { after, test } = require("node:test");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const compiled = mkdtempSync(path.join(tmpdir(), "gutv-announcement-tests-"));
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
    files: [path.join(root, "src/lib/announcementApi.ts")],
  }),
);
execFileSync(path.join(root, "node_modules/.bin/tsc"), ["-p", config], {
  cwd: root,
  stdio: "pipe",
});
const source = readFileSync(
  path.join(compiled, "lib/announcementApi.js"),
  "utf8",
);
function environment() {
  const session = { sessionId: "first", signedIn: true };
  const readers = [],
    requests = [];
  const module = { exports: {} };
  vm.runInNewContext(source, {
    module,
    exports: module.exports,
    Error,
    FileReader: class {
      constructor() {
        readers.push(this);
      }
      readAsDataURL() {}
    },
    require(name) {
      assert.equal(name, "./authApi");
      return {
        readSession: () => ({ ...session }),
        authenticatedGraphqlRequest: async (query, variables) => {
          requests.push({ query, variables });
          return {
            publishAnnouncement: {
              id: 1,
              photoUrl: "/announcement-photos/photo.webp",
            },
          };
        },
      };
    },
  });
  return { session, readers, requests, api: module.exports.announcementApi };
}

test("announcements send the edited photo with the publication key and request its URL", async () => {
  const e = environment();
  const result = e.api.publish("Title", "Body", "key", { size: 100 });
  e.readers[0].result = "data:image/png;base64,cGhvdG8=";
  e.readers[0].onload();
  assert.equal((await result).photoUrl, "/announcement-photos/photo.webp");
  assert.deepEqual(JSON.parse(JSON.stringify(e.requests[0].variables)), {
    title: "Title",
    body: "Body",
    requestId: "key",
    imageBase64: "cGhvdG8=",
  });
  assert.match(e.requests[0].query, /photoUrl/);
});

for (const change of ["switch", "logout"]) {
  test(`photo reading cannot publish after session ${change}`, async () => {
    const e = environment();
    const result = e.api.publish("Title", "Body", "key", { size: 100 });
    const rejected = assert.rejects(result, { name: "SessionChangedError" });
    if (change === "switch") e.session.sessionId = "second";
    else e.session.signedIn = false;
    e.readers[0].result = "data:image/png;base64,cGhvdG8=";
    e.readers[0].onload();
    await rejected;
    assert.equal(e.requests.length, 0);
  });
}

test("oversized photos fail before reading or publishing", async () => {
  const e = environment();
  await assert.rejects(
    e.api.publish("Title", "Body", "key", { size: 5 * 1024 * 1024 + 1 }),
    /5 МБ/,
  );
  assert.equal(e.readers.length, 0);
  assert.equal(e.requests.length, 0);
});

test("text-only announcements still publish", async () => {
  const e = environment();
  await e.api.publish("Title", "Body", "key");
  assert.equal(e.readers.length, 0);
  assert.equal(e.requests[0].variables.imageBase64, null);
});
