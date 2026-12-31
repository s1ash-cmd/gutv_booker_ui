const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { after, test } = require("node:test");

const projectRoot = path.resolve(__dirname, "..");
const compiledDirectory = mkdtempSync(path.join(tmpdir(), "gutv-cart-tests-"));
after(() => rmSync(compiledDirectory, { recursive: true, force: true }));
const configPath = path.join(compiledDirectory, "tsconfig.json");
writeFileSync(
  configPath,
  JSON.stringify({
    compilerOptions: {
      target: "ES2022",
      module: "Node16",
      moduleResolution: "Node16",
      lib: ["ES2022", "DOM"],
      strict: true,
      skipLibCheck: true,
      rootDir: path.join(projectRoot, "src"),
      outDir: compiledDirectory,
      paths: { "@/*": [path.join(projectRoot, "src/*")] },
    },
    files: [path.join(projectRoot, "src/lib/cartStore.ts")],
  }),
);
execFileSync(
  path.join(projectRoot, "node_modules/.bin/tsc"),
  ["--project", configPath],
  {
    cwd: projectRoot,
    stdio: "pipe",
  },
);
const { createCartStore } = require(
  path.join(compiledDirectory, "lib/cartStore.js"),
);

const model = {
  id: 1,
  name: "Camera",
  description: "",
  category: 0,
  access: 0,
  attributes: {},
};
const secondModel = { ...model, id: 2, name: "Lens" };
const clone = (value) => structuredClone(value);
const nextTurn = () => new Promise((resolve) => setImmediate(resolve));
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function environment(quantity = 3) {
  let session = "1:session-a:User";
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  let remote = {
    id: 1,
    editingBookingId: null,
    reason: "server reason",
    startTime: "2026-10-10T09:00:00Z",
    endTime: "2026-10-10T18:00:00Z",
    comment: "server comment",
    updatedAt: "2026-10-01T00:00:00Z",
    items: [{ id: 1, eqModelId: 1, quantity, model, selectedItemIds: [] }],
  };
  const calls = [];
  const booking = { id: 42 };
  function snapshot() {
    return clone(remote);
  }
  function clear() {
    remote = {
      ...remote,
      reason: "",
      startTime: null,
      endTime: null,
      comment: null,
      editingBookingId: null,
      items: [],
    };
  }
  const api = {
    async get_my_cart() {
      calls.push("read");
      return snapshot();
    },
    async add_cart_item(id, selectedItemId) {
      const quantityToAdd = 1;
      calls.push(`add:${id}`);
      const item = remote.items.find((item) => item.eqModelId === id);
      if (item) {
        item.quantity += quantityToAdd;
        if (selectedItemId !== undefined)
          item.selectedItemIds.push(selectedItemId);
      } else
        remote.items.push({
          id,
          eqModelId: id,
          quantity: quantityToAdd,
          model: id === 1 ? model : secondModel,
          selectedItemIds: selectedItemId === undefined ? [] : [selectedItemId],
        });
      return snapshot();
    },
    async set_cart_item_selection(id, selectedItemIds) {
      calls.push(`selection:${id}:${selectedItemIds.join(",")}`);
      remote.items.find((item) => item.eqModelId === id).selectedItemIds = [
        ...selectedItemIds,
      ];
      return snapshot();
    },
    async update_cart_item_quantity(id, nextQuantity) {
      calls.push(`quantity:${id}:${nextQuantity}`);
      remote.items.find((item) => item.eqModelId === id).quantity =
        nextQuantity;
      return snapshot();
    },
    async remove_cart_item(id) {
      calls.push(`remove:${id}`);
      remote.items = remote.items.filter((item) => item.eqModelId !== id);
      return snapshot();
    },
    async clear_cart() {
      calls.push("clear");
      clear();
    },
    async add_booking_items_to_cart() {
      calls.push("repeat");
      return api.add_cart_item(1);
    },
    async prepare_booking_edit(id) {
      calls.push(`edit:${id}`);
      remote = {
        ...remote,
        editingBookingId: id,
        reason: "edit reason",
        comment: "edit comment",
      };
      return snapshot();
    },
    async set_cart_details(details) {
      calls.push("save");
      remote = { ...remote, ...details };
      return snapshot();
    },
    async create_booking_from_cart() {
      calls.push("create");
      clear();
      return clone(booking);
    },
    async update_booking_from_cart(id) {
      calls.push(`update:${id}`);
      clear();
      return { id };
    },
  };
  function create() {
    return createCartStore(api, {
      getSessionKey: () => session,
      getDraftStorage: () => storage,
    });
  }
  return {
    api,
    calls,
    values,
    storage,
    create,
    snapshot,
    setRemote: (value) => {
      remote = value;
    },
    setSession: (value) => {
      session = value;
    },
  };
}

test("rapid decrements read the latest completed snapshot and reduce 3 to 1", async () => {
  const env = environment();
  const store = env.create();
  await store.refreshCart();
  const first = store.removeFromCart(1);
  const second = store.removeFromCart(1);
  assert.equal(store.getSnapshot().isCartUpdating, true);
  await Promise.all([first, second]);
  assert.deepEqual(env.calls, ["read", "quantity:1:2", "quantity:1:1"]);
  assert.equal(store.getSnapshot().cart[1].quantity, 1);
  assert.equal(store.getSnapshot().isCartUpdating, false);
});

test("a pending read cannot finish after a mutation and overwrite its snapshot", async () => {
  const env = environment();
  const gate = deferred();
  env.api.get_my_cart = async () => {
    env.calls.push("read");
    await gate.promise;
    return env.snapshot();
  };
  const store = env.create();
  const read = store.refreshCart();
  const add = store.addToCart(secondModel);
  await nextTurn();
  assert.deepEqual(env.calls, ["read"]);
  gate.resolve();
  await Promise.all([read, add]);
  assert.deepEqual(env.calls, ["read", "add:2"]);
  assert.equal(store.getSnapshot().cart[2].quantity, 1);
});

test("mutations to different models share one queue and preserve every item", async () => {
  const env = environment();
  const gate = deferred();
  const originalAdd = env.api.add_cart_item;
  env.api.add_cart_item = async (id, selectedItemId) => {
    if (id === 1) await gate.promise;
    return originalAdd(id, selectedItemId);
  };
  const store = env.create();
  const first = store.addToCart(model);
  const second = store.addToCart(secondModel);
  await nextTurn();
  assert.equal(env.calls.length, 0);
  gate.resolve();
  await Promise.all([first, second]);
  assert.equal(store.getSnapshot().cart[1].quantity, 4);
  assert.equal(store.getSnapshot().cart[2].quantity, 1);
});

test("one failed operation does not poison later work or leave pending stuck", async () => {
  const env = environment();
  const originalAdd = env.api.add_cart_item;
  env.api.add_cart_item = async (id, selectedItemId) => {
    if (id === 1) throw new Error("offline");
    return originalAdd(id, selectedItemId);
  };
  const store = env.create();
  const failed = store.addToCart(model);
  const rejected = assert.rejects(failed, /offline/);
  const next = store.addToCart(secondModel);
  await rejected;
  await next;
  assert.equal(store.getSnapshot().cart[2].quantity, 1);
  assert.equal(store.getSnapshot().isCartUpdating, false);
});

test("raw dirty draft survives add, read and a provider reload in the same session", async () => {
  const env = environment();
  const store = env.create();
  await store.refreshCart();
  const draft = {
    reason: "new reason",
    startTime: "2026-10-",
    endTime: "",
    comment: "typing...",
  };
  store.updateCartDraft(draft);
  await store.addToCart(secondModel);
  await store.refreshCart();
  assert.deepEqual(store.getSnapshot().cartDraft, draft);
  const restored = env.create();
  await restored.refreshCart();
  assert.deepEqual(restored.getSnapshot().cartDraft, draft);
});

test("only clean draft fields synchronize from a remote snapshot", async () => {
  const env = environment();
  const store = env.create();
  await store.refreshCart();
  store.updateCartDraft({ reason: "keep local" });
  await store.setCartDetails({
    reason: "server change",
    comment: "new server comment",
  });
  assert.equal(store.getSnapshot().cartDraft.reason, "keep local");
  assert.equal(store.getSnapshot().cartDraft.comment, "new server comment");
});

test("new authentication session does not inherit the previous draft", async () => {
  const env = environment();
  const store = env.create();
  await store.refreshCart();
  store.updateCartDraft({ reason: "private draft" });
  env.setSession("1:session-new:User");
  const restored = env.create();
  await restored.refreshCart();
  assert.equal(restored.getSnapshot().cartDraft.reason, "server reason");
});

test("stale response and queued actions cannot change or dispatch under a new account", async () => {
  const env = environment();
  const gate = deferred();
  const oldRemote = env.snapshot();
  env.api.get_my_cart = async () => {
    env.calls.push("read-old");
    return gate.promise;
  };
  const store = env.create();
  const oldRead = store.refreshCart();
  const oldReadRejected = assert.rejects(oldRead, {
    name: "SessionChangedError",
  });
  const oldAdd = store.addToCart(secondModel);
  const oldAddRejected = assert.rejects(oldAdd, {
    name: "SessionChangedError",
  });
  await nextTurn();
  env.setSession("2:session-other:User");
  env.setRemote({ ...oldRemote, reason: "other account", items: [] });
  env.api.get_my_cart = async () => {
    env.calls.push("read-new");
    return env.snapshot();
  };
  await store.refreshCart();
  store.updateCartDraft({ reason: "other draft" });
  gate.resolve(oldRemote);
  await Promise.all([oldReadRejected, oldAddRejected]);
  assert.deepEqual(env.calls, ["read-old", "read-new"]);
  assert.deepEqual(store.getSnapshot().cart, {});
  assert.equal(store.getSnapshot().cartDraft.reason, "other draft");
  assert.equal(store.getSnapshot().isCartUpdating, false);
});

test("clear removes the draft from memory and sessionStorage", async () => {
  const env = environment();
  const store = env.create();
  await store.refreshCart();
  store.updateCartDraft({ reason: "discard" });
  await store.clearCart();
  assert.equal(store.getSnapshot().cartDraft.reason, "");
  assert.deepEqual(store.getSnapshot().cart, {});
  assert.equal(env.values.size, 0);
});

test("preparing an edit resets dirty draft even for the same booking id", async () => {
  const env = environment();
  const store = env.create();
  await store.prepareBookingEdit(8);
  store.updateCartDraft({ reason: "discard" });
  await store.prepareBookingEdit(8);
  assert.equal(store.getSnapshot().editingBookingId, 8);
  assert.equal(store.getSnapshot().cartDraft.reason, "edit reason");
  assert.equal(env.values.size, 0);
});

test("atomic submit waits earlier operations and blocks changes between save and checkout", async () => {
  const env = environment();
  const saveGate = deferred();
  const originalSave = env.api.set_cart_details;
  env.api.set_cart_details = async (details) => {
    await saveGate.promise;
    return originalSave(details);
  };
  const store = env.create();
  await store.refreshCart();
  const previousAdd = store.addToCart(secondModel);
  const submit = store.submitBookingFromCart({
    reason: "submit",
    startTime: "2026-10-10T09:00:00Z",
    endTime: "2026-10-10T18:00:00Z",
  });
  const laterAdd = store.addToCart(model);
  await nextTurn();
  assert.deepEqual(env.calls, ["read", "add:2"]);
  saveGate.resolve();
  await previousAdd;
  assert.equal((await submit).id, 42);
  await laterAdd;
  assert.deepEqual(env.calls, ["read", "add:2", "save", "create", "add:1"]);
  assert.equal(store.getSnapshot().cart[1].quantity, 1);
  assert.equal(store.getSnapshot().cartDraft.reason, "");
});

test("successful checkout clears draft and edit mode; failed checkout preserves draft", async () => {
  const env = environment();
  const store = env.create();
  await store.prepareBookingEdit(8);
  store.updateCartDraft({ reason: "keep after error" });
  const originalUpdate = env.api.update_booking_from_cart;
  env.api.update_booking_from_cart = async () => {
    throw new Error("not available");
  };
  await assert.rejects(
    store.submitBookingFromCart({ reason: "submit" }, 8),
    /not available/,
  );
  assert.equal(store.getSnapshot().cartDraft.reason, "keep after error");
  assert.equal(store.getSnapshot().editingBookingId, 8);
  env.api.update_booking_from_cart = originalUpdate;
  assert.equal(
    (await store.submitBookingFromCart({ reason: "submit" }, 8)).id,
    8,
  );
  assert.equal(store.getSnapshot().cartDraft.reason, "");
  assert.equal(store.getSnapshot().editingBookingId, null);
  assert.equal(env.values.size, 0);
});

test("logout during details save prevents checkout and cannot resurrect old state", async () => {
  const env = environment();
  const gate = deferred();
  env.api.set_cart_details = () => gate.promise;
  const store = env.create();
  const submit = store.submitBookingFromCart({ reason: "submit" });
  const rejected = assert.rejects(submit, { name: "SessionChangedError" });
  await nextTurn();
  env.setSession(null);
  store.syncSession();
  gate.resolve(env.snapshot());
  await rejected;
  assert.equal(env.calls.includes("create"), false);
  assert.deepEqual(store.getSnapshot().cart, {});
  assert.equal(store.getSnapshot().cartDraft.reason, "");
  assert.equal(store.getSnapshot().isCartUpdating, false);
});

test("unauthenticated cart is not stuck loading and ignores invalid persisted drafts", async () => {
  const env = environment();
  env.setSession(null);
  const store = env.create();
  store.syncSession();
  assert.equal(store.getSnapshot().isCartLoading, false);
  await assert.rejects(store.refreshCart(), /войдите/);
  env.setSession("1:session-a:User");
  env.values.set(
    "gutv-booker:cart-draft:1:session-a:User",
    JSON.stringify({ sessionKey: "other", draft: { reason: "invalid" } }),
  );
  await store.refreshCart();
  assert.equal(store.getSnapshot().cartDraft.reason, "server reason");
});

test("inventory choices survive refresh and adding another specific item", async () => {
  const env = environment(2);
  const store = env.create();
  await store.refreshCart();
  assert.deepEqual(store.getSnapshot().cart[1].selectedItemIds, []);
  await store.setItemSelection(1, [12]);
  await store.refreshCart();
  assert.deepEqual(store.getSnapshot().cart[1].selectedItemIds, [12]);
  await store.addToCart(secondModel, 21);
  assert.deepEqual(store.getSnapshot().cart[2].selectedItemIds, [21]);
  await store.setItemSelection(1, []);
  assert.deepEqual(store.getSnapshot().cart[1].selectedItemIds, []);
});

test("inventory choice changes join the checkout queue and late responses cannot cross accounts", async () => {
  const env = environment(2);
  const store = env.create();
  await store.refreshCart();
  const gate = deferred();
  const original = env.api.set_cart_item_selection;
  env.api.set_cart_item_selection = async (...args) => {
    await gate.promise;
    return original(...args);
  };
  const selecting = store.setItemSelection(1, [12]);
  const submitting = store.submitBookingFromCart({ reason: "Съемка" });
  await nextTurn();
  assert.equal(env.calls.includes("save"), false);
  gate.resolve();
  await selecting;
  await submitting;
  assert.ok(env.calls.indexOf("selection:1:12") < env.calls.indexOf("save"));

  await store.addToCart(model);
  const late = deferred();
  env.api.set_cart_item_selection = () => late.promise;
  const pending = store.setItemSelection(1, [12]);
  const rejected = assert.rejects(pending, { name: "SessionChangedError" });
  await nextTurn();
  env.setSession("2:other:User");
  store.syncSession();
  late.resolve(env.snapshot());
  await rejected;
  assert.deepEqual(store.getSnapshot().cart, {});
});

test("booking edit sends captured revision and preserves draft on revision conflict", async () => {
  const env = environment(1);
  const store = env.create();
  let capturedRevision = null;
  let editingId = null;
  let editingRev = null;
  env.api.prepare_booking_edit = async (bookingId) => {
    editingId = bookingId;
    editingRev = 4;
    return {
      ...env.snapshot(),
      editingBookingId: editingId,
      editingBookingRevision: editingRev,
      reason: "Исходная причина",
    };
  };
  const origSetDetails = env.api.set_cart_details;
  env.api.set_cart_details = async (details) => ({
    ...(await origSetDetails(details)),
    editingBookingId: editingId,
    editingBookingRevision: editingRev,
  });
  env.api.update_booking_from_cart = async (_bookingId, expectedRevision) => {
    capturedRevision = expectedRevision;
    throw new Error("Бронирование изменилось");
  };

  await store.prepareBookingEdit(77);
  assert.equal(store.getSnapshot().editingBookingRevision, 4);
  store.updateCartDraft({ reason: "Обновлённый черновик" });

  await assert.rejects(
    store.submitBookingFromCart({ reason: "Обновлённый черновик" }, 77),
    /Бронирование изменилось/,
  );
  assert.equal(capturedRevision, 4);
  assert.equal(store.getSnapshot().editingBookingId, 77);
  assert.equal(store.getSnapshot().editingBookingRevision, 4);
  assert.equal(store.getSnapshot().cartDraft.reason, "Обновлённый черновик");
  assert.ok(store.getSnapshot().cart[1]);
});

test("stale tab rev 4 cannot overwrite booking after another tab reopened rev 5", async () => {
  const env = environment(1);
  const store = env.create();
  let setDetailsGuard = null;
  let updateCalled = false;

  env.api.prepare_booking_edit = async (bookingId) => ({
    ...env.snapshot(),
    editingBookingId: bookingId,
    editingBookingRevision: 4,
    reason: "Версия 4",
  });
  env.api.set_cart_details = async (details, editGuard) => {
    setDetailsGuard = editGuard;
    // Simulate another tab having reopened the same booking at rev 5
    return {
      ...env.snapshot(),
      ...details,
      editingBookingId: 77,
      editingBookingRevision: 5,
    };
  };
  env.api.update_booking_from_cart = async () => {
    updateCalled = true;
    return { id: 77 };
  };

  await store.prepareBookingEdit(77);
  assert.equal(store.getSnapshot().editingBookingRevision, 4);
  store.updateCartDraft({ reason: "Правка со старой вкладки" });

  await assert.rejects(
    store.submitBookingFromCart({ reason: "Правка со старой вкладки" }, 77),
    (err) =>
      err?.details?.[0]?.extensions?.code === "BOOKING_CHANGED" &&
      /изменились/i.test(err.message),
  );
  assert.deepEqual(setDetailsGuard, {
    expectedEditingBookingId: 77,
    expectedEditingRevision: 4,
  });
  assert.equal(updateCalled, false);
  assert.equal(store.getSnapshot().editingBookingRevision, 4);
  assert.equal(
    store.getSnapshot().cartDraft.reason,
    "Правка со старой вкладки",
  );
});

test("server UTC timestamps map to Moscow (UTC+3) datetime-local strings", async () => {
  const env = environment(1);
  const store = env.create();
  await store.refreshCart();
  assert.equal(store.getSnapshot().cartDraft.startTime, "2026-10-10T12:00");
  assert.equal(store.getSnapshot().cartDraft.endTime, "2026-10-10T21:00");
});

test("core subscribers ignore draft typing and sessionStorage writes are debounced until flush", async () => {
  const env = environment(1);
  let storageWrites = 0;
  const origSetItem = env.storage.setItem;
  env.storage.setItem = (key, value) => {
    storageWrites += 1;
    return origSetItem(key, value);
  };
  const store = env.create();
  await store.refreshCart();
  const writesAfterRefresh = storageWrites;

  let coreNotifications = 0;
  let draftNotifications = 0;
  const unsubCore = store.subscribeCore(() => {
    coreNotifications += 1;
  });
  const unsubDraft = store.subscribeDraft(() => {
    draftNotifications += 1;
  });

  try {
    store.updateCartDraft({ reason: "a" });
    store.updateCartDraft({ reason: "ab" });
    store.updateCartDraft({ reason: "abc" });
    assert.equal(coreNotifications, 0);
    assert.equal(draftNotifications, 3);
    assert.equal(storageWrites, writesAfterRefresh);

    store.flushDraft();
    assert.equal(storageWrites, writesAfterRefresh + 1);
    const saved = JSON.parse([...env.values.values()][0]);
    assert.equal(saved.draft.reason, "abc");
  } finally {
    unsubCore();
    unsubDraft();
  }
});

test("reloaded store detects persisted draft revision mismatch (4 vs 5) without mixing or losing edits", async () => {
  const env = environment(1);
  let serverRev = 4;
  let serverReason = "Server rev 4";
  env.api.prepare_booking_edit = async (bookingId) => ({
    ...env.snapshot(),
    editingBookingId: bookingId,
    editingBookingRevision: serverRev,
    reason: serverReason,
  });
  env.api.get_my_cart = async () => ({
    ...env.snapshot(),
    editingBookingId: 77,
    editingBookingRevision: serverRev,
    reason: serverReason,
  });
  let submitted = false;
  env.api.update_booking_from_cart = async () => {
    submitted = true;
    return { id: 77 };
  };

  const tab1 = env.create();
  await tab1.prepareBookingEdit(77);
  tab1.updateCartDraft({ reason: "Old tab" });
  tab1.flushDraft();

  // Another tab reopens booking 77 at rev 5 with a new reason.
  serverRev = 5;
  serverReason = "Server rev 5";

  // Reload with the same sessionStorage.
  const reloaded = env.create();
  await reloaded.refreshCart();

  // Old local edit is NOT silently mixed into rev 5 and NOT silently lost.
  assert.equal(reloaded.getSnapshot().editingBookingRevision, 5);
  assert.equal(reloaded.getSnapshot().cartDraft.reason, "Server rev 5");
  assert.ok(reloaded.getSnapshot().draftConflict);
  assert.equal(
    reloaded.getSnapshot().draftConflict.localDraft.reason,
    "Old tab",
  );
  assert.equal(
    reloaded.getSnapshot().draftConflict.localEditingBookingRevision,
    4,
  );
  assert.equal(
    reloaded.getSnapshot().draftConflict.remoteEditingBookingRevision,
    5,
  );

  // Submitting before resolving conflict is blocked.
  await assert.rejects(
    reloaded.submitBookingFromCart({ reason: "Old tab" }, 77),
    (err) => err?.details?.[0]?.extensions?.code === "BOOKING_CHANGED",
  );
  assert.equal(submitted, false);

  // Explicit choice: apply local edits onto rev 5.
  reloaded.resolveDraftConflictApplyLocal();
  assert.equal(reloaded.getSnapshot().draftConflict, null);
  assert.equal(reloaded.getSnapshot().cartDraft.reason, "Old tab");

  // Also test keep-remote choice on a fresh reload with a legacy (unknown revision) persisted draft.
  env.values.set(
    "gutv-booker:cart-draft:1:session-a:User",
    JSON.stringify({
      sessionKey: "1:session-a:User",
      draft: {
        reason: "Legacy unknown rev",
        startTime: "",
        endTime: "",
        comment: "",
      },
      dirtyFields: ["reason"],
      editingBookingId: 77,
    }),
  );
  const legacyReloaded = env.create();
  await legacyReloaded.refreshCart();
  assert.equal(legacyReloaded.getSnapshot().cartDraft.reason, "Server rev 5");
  assert.ok(legacyReloaded.getSnapshot().draftConflict);
  assert.equal(
    legacyReloaded.getSnapshot().draftConflict.localEditingBookingRevision,
    null,
  );
  assert.equal(
    legacyReloaded.getSnapshot().draftConflict.localDraft.reason,
    "Legacy unknown rev",
  );
  legacyReloaded.resolveDraftConflictKeepRemote();
  assert.equal(legacyReloaded.getSnapshot().draftConflict, null);
  assert.equal(legacyReloaded.getSnapshot().cartDraft.reason, "Server rev 5");
});

test("in-page refreshCart without reload detects rev 4 -> rev 5 conflict and preserves local draft", async () => {
  const env = environment(1);
  let serverRev = 4;
  let serverReason = "Server rev 4";
  env.api.prepare_booking_edit = async (bookingId) => ({
    ...env.snapshot(),
    editingBookingId: bookingId,
    editingBookingRevision: serverRev,
    reason: serverReason,
  });
  env.api.get_my_cart = async () => ({
    ...env.snapshot(),
    editingBookingId: 77,
    editingBookingRevision: serverRev,
    reason: serverReason,
  });

  const store = env.create();
  await store.prepareBookingEdit(77);
  store.updateCartDraft({ reason: "Open tab unsaved" });

  // Server advances to rev 5 while page stays open.
  serverRev = 5;
  serverReason = "Server rev 5";
  await store.refreshCart();

  assert.equal(store.getSnapshot().editingBookingRevision, 5);
  assert.equal(store.getSnapshot().cartDraft.reason, "Server rev 5");
  assert.ok(store.getSnapshot().draftConflict);
  assert.equal(
    store.getSnapshot().draftConflict.localDraft.reason,
    "Open tab unsaved",
  );
  assert.equal(
    store.getSnapshot().draftConflict.localEditingBookingRevision,
    4,
  );
  assert.equal(
    store.getSnapshot().draftConflict.remoteEditingBookingRevision,
    5,
  );
});

test("normal-mode tab sends explicit null edit guard on mutations, submit, and clearCart", async () => {
  const env = environment(1);
  const guards = [];
  const origSetDetails = env.api.set_cart_details;
  const origClear = env.api.clear_cart;
  const origAdd = env.api.add_cart_item;

  env.api.set_cart_details = async (details, guard) => {
    guards.push({ op: "set_cart_details", guard });
    return origSetDetails(details);
  };
  env.api.clear_cart = async (guard) => {
    guards.push({ op: "clear_cart", guard });
    return origClear();
  };
  env.api.add_cart_item = async (id, selectedId, guard) => {
    guards.push({ op: "add_cart_item", guard });
    return origAdd(id, selectedId);
  };

  const store = env.create();
  await store.refreshCart();
  await store.addToCart(secondModel);
  await store.setCartDetails({ reason: "Normal mode" });
  await store.clearCart();
  await store.clearCart(true);

  assert.deepEqual(guards, [
    {
      op: "add_cart_item",
      guard: { expectedEditingBookingId: null, expectedEditingRevision: null },
    },
    {
      op: "set_cart_details",
      guard: { expectedEditingBookingId: null, expectedEditingRevision: null },
    },
    {
      op: "clear_cart",
      guard: { expectedEditingBookingId: null, expectedEditingRevision: null },
    },
    {
      op: "clear_cart",
      guard: undefined,
    },
  ]);

  // If Tab B switched server cart to edit mode, Tab A's submit rejects before checkout.
  await store.refreshCart();
  let createCalled = false;
  env.api.set_cart_details = async (details, guard) => {
    guards.push({ op: "submit_details", guard });
    return {
      ...env.snapshot(),
      ...details,
      editingBookingId: 77,
      editingBookingRevision: 1,
    };
  };
  env.api.create_booking_from_cart = async () => {
    createCalled = true;
    return { id: 99 };
  };
  await assert.rejects(
    store.submitBookingFromCart({ reason: "Tab A submit" }, null),
    (err) => err?.details?.[0]?.extensions?.code === "BOOKING_CHANGED",
  );
  assert.equal(createCalled, false);
});

test("cartRevision guards concurrent checkout and binds replace consent to the confirmed snapshot", async () => {
  const env = environment(1);
  let rev = 10;
  let capturedDetailsGuard = null;
  let capturedUpdateArgs = null;
  let capturedCreateCartRev = null;
  const prepCalls = [];
  const repeatCalls = [];

  env.api.prepare_booking_edit = async (bookingId, replaceCart, cartRev) => {
    prepCalls.push({ bookingId, replaceCart, cartRev });
    rev += 1;
    return {
      ...env.snapshot(),
      revision: rev,
      editingBookingId: bookingId,
      editingBookingRevision: 1,
      reason: `Booking #${bookingId}`,
    };
  };
  env.api.add_booking_items_to_cart = async (
    bookingId,
    replaceCart,
    cartRev,
  ) => {
    repeatCalls.push({ bookingId, replaceCart, cartRev });
    rev += 1;
    return {
      ...env.snapshot(),
      revision: rev,
      editingBookingId: null,
      editingBookingRevision: null,
    };
  };
  env.api.set_cart_details = async (details, guard) => {
    capturedDetailsGuard = guard;
    rev += 1;
    return {
      ...env.snapshot(),
      ...details,
      revision: rev,
      editingBookingId: 50,
      editingBookingRevision: 1,
    };
  };
  env.api.update_booking_from_cart = async (
    bookingId,
    expectedRevision,
    expectedCartRevision,
  ) => {
    capturedUpdateArgs = { bookingId, expectedRevision, expectedCartRevision };
    const err = new Error("Состав корзины изменился в другой вкладке");
    err.details = [
      { message: err.message, extensions: { code: "BOOKING_CHANGED" } },
    ];
    throw err;
  };
  env.api.create_booking_from_cart = async (expectedCartRevision) => {
    capturedCreateCartRev = expectedCartRevision;
    return { id: 999 };
  };

  const store = env.create();
  await store.prepareBookingEdit(50);
  assert.equal(store.getSnapshot().cartRevision, 11);

  // Replace consent sends the currently visible cartRevision (11)
  await store.prepareBookingEdit(50, true);
  assert.deepEqual(prepCalls[1], {
    bookingId: 50,
    replaceCart: true,
    cartRev: 11,
  });
  assert.equal(store.getSnapshot().cartRevision, 12);

  // Submit sends expectedCartRevision=12 to set_cart_details, then incremented 13 to update_booking_from_cart;
  // when checkout fails with BOOKING_CHANGED, local draft is preserved.
  store.updateCartDraft({ reason: "My unsaved reason" });
  await assert.rejects(
    store.submitBookingFromCart({ reason: "My unsaved reason" }, 50),
    (err) => err?.details?.[0]?.extensions?.code === "BOOKING_CHANGED",
  );
  assert.deepEqual(capturedDetailsGuard, {
    expectedEditingBookingId: 50,
    expectedEditingRevision: 1,
    expectedCartRevision: 12,
  });
  assert.deepEqual(capturedUpdateArgs, {
    bookingId: 50,
    expectedRevision: 1,
    expectedCartRevision: 13,
  });
  assert.equal(store.getSnapshot().cartDraft.reason, "My unsaved reason");
  assert.equal(store.getSnapshot().editingBookingId, 50);

  // Repeat consent also binds to current cartRevision (13) and create_booking_from_cart receives latest revision
  await store.addBookingItemsToCart(50, true);
  assert.deepEqual(repeatCalls[0], {
    bookingId: 50,
    replaceCart: true,
    cartRev: 13,
  });
  assert.equal(store.getSnapshot().cartRevision, 14);
  env.api.set_cart_details = async (details, guard) => {
    capturedDetailsGuard = guard;
    rev += 1;
    return {
      ...env.snapshot(),
      ...details,
      revision: rev,
      editingBookingId: null,
      editingBookingRevision: null,
    };
  };
  await store.submitBookingFromCart({ reason: "New booking" }, null);
  assert.equal(capturedDetailsGuard.expectedCartRevision, 14);
  assert.equal(capturedCreateCartRev, 15);
});

test("repeated conflict 4 -> 5 -> 6 preserves initial rev-4 edits across refresh and reload", async () => {
  const env = environment(1);
  let serverRev = 4;
  let serverReason = "Server rev 4";
  let serverComment = "Comment rev 4";

  env.api.prepare_booking_edit = async (bookingId) => ({
    ...env.snapshot(),
    revision: 1,
    editingBookingId: bookingId,
    editingBookingRevision: serverRev,
    reason: serverReason,
    comment: serverComment,
  });
  env.api.get_my_cart = async () => ({
    ...env.snapshot(),
    revision: serverRev,
    editingBookingId: 77,
    editingBookingRevision: serverRev,
    reason: serverReason,
    comment: serverComment,
  });

  const store = env.create();
  await store.prepareBookingEdit(77);
  store.updateCartDraft({ reason: "Initial rev-4 reason" });
  store.flushDraft();

  // Server moves to rev 5 -> creates draftConflict preserving rev-4 reason
  serverRev = 5;
  serverReason = "Server rev 5";
  serverComment = "Comment rev 5";
  await store.refreshCart();
  assert.equal(
    store.getSnapshot().draftConflict?.localDraft.reason,
    "Initial rev-4 reason",
  );

  // Leave conflict unresolved and attempt to edit comment + flushDraft
  store.updateCartDraft({ comment: "Should be blocked while conflict open" });
  store.flushDraft();
  assert.equal(store.getSnapshot().cartDraft.comment, "Comment rev 5");
  assert.equal(
    store.getSnapshot().draftConflict?.localDraft.reason,
    "Initial rev-4 reason",
  );

  // Server moves to rev 6 -> refreshCart must STILL keep the initial rev-4 reason
  serverRev = 6;
  serverReason = "Server rev 6";
  serverComment = "Comment rev 6";
  await store.refreshCart();
  assert.equal(store.getSnapshot().cartDraft.reason, "Server rev 6");
  assert.equal(
    store.getSnapshot().draftConflict?.localDraft.reason,
    "Initial rev-4 reason",
  );
  assert.equal(
    store.getSnapshot().draftConflict?.localEditingBookingRevision,
    4,
  );
  assert.equal(
    store.getSnapshot().draftConflict?.remoteEditingBookingRevision,
    6,
  );

  // Reload from sessionStorage on rev 6 -> initial rev-4 reason STILL intact!
  const reloadedApply = env.create();
  await reloadedApply.refreshCart();
  assert.equal(
    reloadedApply.getSnapshot().draftConflict?.localDraft.reason,
    "Initial rev-4 reason",
  );
  assert.equal(
    reloadedApply.getSnapshot().draftConflict?.localEditingBookingRevision,
    4,
  );
  assert.equal(
    reloadedApply.getSnapshot().draftConflict?.remoteEditingBookingRevision,
    6,
  );

  // Resolution 1: apply local rev-4 edits onto rev 6 and verify input unlocks
  reloadedApply.resolveDraftConflictApplyLocal();
  assert.equal(reloadedApply.getSnapshot().draftConflict, null);
  assert.equal(
    reloadedApply.getSnapshot().cartDraft.reason,
    "Initial rev-4 reason",
  );
  reloadedApply.updateCartDraft({ comment: "Unlocked edit" });
  assert.equal(reloadedApply.getSnapshot().cartDraft.comment, "Unlocked edit");

  // Resolution 2: keep remote rev 6 on a fresh conflict and verify input unlocks
  serverRev = 4;
  serverReason = "Server rev 4";
  const store2 = env.create();
  await store2.prepareBookingEdit(77);
  store2.updateCartDraft({ reason: "Rev-4 draft to discard" });
  store2.flushDraft();
  serverRev = 5;
  serverReason = "Server rev 5";
  await store2.refreshCart();
  serverRev = 6;
  serverReason = "Server rev 6";
  await store2.refreshCart();
  assert.equal(
    store2.getSnapshot().draftConflict?.localDraft.reason,
    "Rev-4 draft to discard",
  );
  store2.resolveDraftConflictKeepRemote();
  assert.equal(store2.getSnapshot().draftConflict, null);
  assert.equal(store2.getSnapshot().cartDraft.reason, "Server rev 6");
  store2.updateCartDraft({ comment: "Unlocked after keep-remote" });
  assert.equal(
    store2.getSnapshot().cartDraft.comment,
    "Unlocked after keep-remote",
  );
});

test("applySelectionsToCart updates items and applies new dates while preserving unsaved comment on merge", async () => {
  const env = environment(1);
  env.api.apply_selections_to_cart = async (input) => {
    env.calls.push(
      `apply:${input.replaceCart ? "replace" : "merge"}:${input.selections.length}`,
    );
    return {
      id: 1,
      editingBookingId: null,
      revision: 2,
      reason: input.reason ?? "server reason",
      startTime: input.startTime ?? "2026-10-10T09:00:00Z",
      endTime: input.endTime ?? "2026-10-10T18:00:00Z",
      comment: "server comment",
      updatedAt: "2026-10-02T00:00:00Z",
      items: [
        {
          id: 1,
          eqModelId: 1,
          quantity: 1,
          model,
          selectedItemIds: [11],
        },
        {
          id: 2,
          eqModelId: 2,
          quantity: 1,
          model: secondModel,
          selectedItemIds: [22],
        },
      ],
    };
  };

  const store = env.create();
  await store.refreshCart();
  store.updateCartDraft({
    comment: "unsaved local comment",
    startTime: "2026-10-10T12:00",
    endTime: "2026-10-10T15:00",
  });

  await store.applySelectionsToCart({
    selections: [{ eqModelId: 2, selectedItemIds: [22] }],
    replaceCart: false,
    startTime: "2026-10-15T07:00:00Z",
    endTime: "2026-10-15T15:00:00Z",
  });

  const snap = store.getSnapshot();
  assert.equal(Object.keys(snap.cart).length, 2);
  assert.equal(snap.cartDraft.startTime, "2026-10-15T10:00");
  assert.equal(snap.cartDraft.endTime, "2026-10-15T18:00");
  assert.equal(snap.cartDraft.comment, "unsaved local comment");

  // Replacing clears dirty local comment.
  await store.applySelectionsToCart({
    selections: [{ eqModelId: 2, selectedItemIds: [22] }],
    replaceCart: true,
    reason: "Интервью",
  });
  assert.equal(store.getSnapshot().cartDraft.reason, "Интервью");
  assert.equal(store.getSnapshot().cartDraft.comment, "server comment");
});
