const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { after, test } = require("node:test");
const vm = require("node:vm");
const { createHookHarness, deferred } = require("./helpers/hookHarness.cjs");

const root = path.resolve(__dirname, "..");
const compiled = mkdtempSync(path.join(tmpdir(), "gutv-register-form-"));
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
      jsx: "react-jsx",
      esModuleInterop: true,
      typeRoots: [path.join(root, "node_modules/@types")],
      types: ["node", "react"],
      rootDir: path.join(root, "src"),
      outDir: compiled,
      paths: { "@/*": [path.join(root, "src/*")] },
    },
    files: [
      path.join(root, "src/components/ui/my/RegisterForm.tsx"),
      path.join(root, "src/lib/api.ts"),
    ],
  }),
);
execFileSync(path.join(root, "node_modules/.bin/tsc"), ["-p", config], {
  cwd: root,
  stdio: "pipe",
});

const registerSource = readFileSync(
  path.join(compiled, "components/ui/my/RegisterForm.js"),
  "utf8",
);
const apiSource = readFileSync(path.join(compiled, "lib/api.js"), "utf8");

function makeJwt(payload) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256" })).toString(
    "base64url",
  );
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.sig`;
}

function findNode(node, predicate) {
  if (node == null || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findNode(item, predicate);
      if (found) return found;
    }
    return null;
  }
  if (predicate(node)) return node;
  return findNode(node.props?.children, predicate);
}

function setupForm({
  registerImpl,
  getMeImpl,
  readSessionImpl,
  tokenUserImpl,
}) {
  const harness = createHookHarness();
  const setUserCalls = [];
  const routes = [];
  const apiModule = { exports: {} };
  vm.runInNewContext(apiSource, {
    module: apiModule,
    exports: apiModule.exports,
    process: { env: { NEXT_PUBLIC_API_URL: "http://localhost:5000" } },
    URL,
    fetch: async () => {
      throw new Error("unexpected fetch");
    },
  });

  const jsx = (type, props, key) => ({ type, props, key });
  const module = { exports: {} };
  vm.runInNewContext(registerSource, {
    module,
    exports: module.exports,
    FormData: class MockFormData {
      constructor(values) {
        this.values = values;
      }
      get(key) {
        return this.values[key] ?? "";
      }
    },
    TextEncoder,
    Date,
    require(name) {
      if (name === "react") return harness.react;
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
      if (name === "lucide-react") return { Eye: "Eye", EyeOff: "EyeOff" };
      if (name === "next/link") return { __esModule: true, default: "a" };
      if (name === "next/navigation")
        return { useRouter: () => ({ push: (url) => routes.push(url) }) };
      if (name === "@/components/layout/BrandLogo")
        return { BrandLogo: "BrandLogo" };
      if (name === "@/components/ui/button") return { Button: "button" };
      if (name === "@/components/ui/card")
        return { Card: "div", CardContent: "div" };
      if (name === "@/components/ui/input") return { Input: "input" };
      if (name === "@/components/ui/label") return { Label: "label" };
      if (name === "@/lib/api") return apiModule.exports;
      if (name === "@/lib/authApi")
        return {
          authApi: {
            register: registerImpl,
            readSession: readSessionImpl,
          },
        };
      if (name === "@/lib/userApi")
        return {
          userApi: {
            get_me: getMeImpl,
          },
        };
      if (name === "@/contexts/AuthContext")
        return {
          useAuth: () => ({
            setUser: (user) => setUserCalls.push(user),
          }),
          userFromAccessToken: tokenUserImpl,
        };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });

  harness.mount(() => module.exports.RegisterForm());
  const form = findNode(harness.view, (n) => n.type === "form");
  assert.ok(form, "expected form element");

  async function submit() {
    await form.props.onSubmit({
      preventDefault() {},
      currentTarget: {
        firstName: "Иван",
        lastName: "Петров",
        login: "ivan_petrov",
        password: "password123",
        confirmPassword: "password123",
      },
    });
  }

  return {
    submit,
    setUserCalls,
    routes,
    ApiError: apiModule.exports.ApiError,
  };
}

test("logout during get_me does not restore old JWT user or navigate home", async () => {
  const token = makeJwt({ sub: "11", unique_name: "ivan_petrov" });
  let session = { sessionId: "sess-1", signedIn: true };
  const meGate = deferred();

  const env = setupForm({
    registerImpl: async () => ({ accessToken: token }),
    getMeImpl: () => meGate.promise,
    readSessionImpl: () => session,
    tokenUserImpl: () => ({
      id: "11",
      login: "ivan_petrov",
      name: "Иван Петров",
      role: "User",
      isTelegramLinked: false,
      avatarSeed: null,
      avatarUrl: null,
    }),
  });

  const submitting = env.submit();
  await new Promise((resolve) => setImmediate(resolve));
  // User logs out in another tab while get_me is pending.
  session = { sessionId: "sess-logged-out", signedIn: false };
  const err = new Error("Сессия изменилась");
  err.name = "SessionChangedError";
  meGate.reject(err);

  await submitting;
  assert.deepEqual(env.setUserCalls, []);
  assert.deepEqual(env.routes, []);
});

test("account switch during get_me does not overwrite the new account on error or late success", async () => {
  const token = makeJwt({ sub: "11", unique_name: "ivan_petrov" });
  const tokenUser = {
    id: "11",
    login: "ivan_petrov",
    name: "Иван Петров",
    role: "User",
    isTelegramLinked: false,
    avatarSeed: null,
    avatarUrl: null,
  };

  // Case A: get_me fails with SessionChangedError after another tab logs in as Account B
  let sessionA = { sessionId: "sess-a", signedIn: true };
  const gateA = deferred();
  const envA = setupForm({
    registerImpl: async () => ({ accessToken: token }),
    getMeImpl: () => gateA.promise,
    readSessionImpl: () => sessionA,
    tokenUserImpl: () => tokenUser,
  });
  const subA = envA.submit();
  await new Promise((resolve) => setImmediate(resolve));
  sessionA = { sessionId: "sess-b", signedIn: true };
  const err = new Error("Сессия изменилась");
  err.name = "SessionChangedError";
  gateA.reject(err);
  await subA;
  assert.deepEqual(envA.setUserCalls, []);
  assert.deepEqual(envA.routes, []);

  // Case B: get_me resolves late after another tab already switched to Account B
  let sessionB = { sessionId: "sess-a", signedIn: true };
  const gateB = deferred();
  const envB = setupForm({
    registerImpl: async () => ({ accessToken: token }),
    getMeImpl: () => gateB.promise,
    readSessionImpl: () => sessionB,
    tokenUserImpl: () => tokenUser,
  });
  const subB = envB.submit();
  await new Promise((resolve) => setImmediate(resolve));
  sessionB = { sessionId: "sess-b", signedIn: true };
  gateB.resolve({
    id: 11,
    login: "ivan_petrov",
    name: "Иван Петров",
    role: "User",
    isTelegramLinked: false,
    avatarSeed: null,
    avatarUrl: null,
  });
  await subB;
  assert.deepEqual(envB.setUserCalls, []);
  assert.deepEqual(envB.routes, []);
});

test("temporary network failure in the same active session falls back to JWT user and navigates home", async () => {
  const token = makeJwt({ sub: "11", unique_name: "ivan_petrov" });
  const session = { sessionId: "sess-active", signedIn: true };
  const tokenUser = {
    id: "11",
    login: "ivan_petrov",
    name: "Иван Петров",
    role: "User",
    isTelegramLinked: false,
    avatarSeed: null,
    avatarUrl: null,
  };

  const env = setupForm({
    registerImpl: async () => ({ accessToken: token }),
    getMeImpl: async () => {
      throw new TypeError("Failed to fetch");
    },
    readSessionImpl: () => session,
    tokenUserImpl: (receivedToken) => {
      assert.equal(receivedToken, token);
      return tokenUser;
    },
  });

  await env.submit();
  assert.deepEqual(env.setUserCalls, [tokenUser]);
  assert.deepEqual(env.routes, ["/"]);

  // 401 auth rejection must NOT fall back even if session flag is still true
  const env401 = setupForm({
    registerImpl: async () => ({ accessToken: token }),
    getMeImpl: async () => {
      throw new env401.ApiError(401, "Unauthorized");
    },
    readSessionImpl: () => session,
    tokenUserImpl: () => tokenUser,
  });
  await env401.submit();
  assert.deepEqual(env401.setUserCalls, []);
  assert.deepEqual(env401.routes, []);
});

test("register uses user from AuthPayload directly without calling get_me", async () => {
  const token = makeJwt({ sub: "15", unique_name: "ivan_petrov" });
  const session = { sessionId: "sess-direct", signedIn: true };
  const payloadUser = {
    id: "15",
    login: "ivan_petrov",
    name: "Иван Петров",
    role: "User",
    isTelegramLinked: false,
    avatarSeed: "seed-15",
    avatarUrl: null,
  };
  let getMeCalled = false;

  const env = setupForm({
    registerImpl: async () => ({ accessToken: token, user: payloadUser }),
    getMeImpl: async () => {
      getMeCalled = true;
      throw new Error("get_me should not be called");
    },
    readSessionImpl: () => session,
    tokenUserImpl: () => {
      throw new Error("token decode should not be called");
    },
  });

  await env.submit();
  assert.equal(getMeCalled, false);
  assert.deepEqual(env.setUserCalls, [payloadUser]);
  assert.deepEqual(env.routes, ["/"]);
});
