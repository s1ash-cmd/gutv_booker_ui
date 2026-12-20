const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { after, test } = require("node:test");

const root = path.resolve(__dirname, "..");
const compiled = mkdtempSync(path.join(tmpdir(), "gutv-admin-dash-"));
after(() => rmSync(compiled, { recursive: true, force: true }));

const config = path.join(compiled, "tsconfig.json");
writeFileSync(
  config,
  JSON.stringify({
    compilerOptions: {
      target: "ES2022",
      module: "Node16",
      moduleResolution: "Node16",
      lib: ["ES2022"],
      strict: true,
      skipLibCheck: true,
      rootDir: path.join(root, "src"),
      outDir: compiled,
    },
    files: [
      path.join(root, "src/lib/dateFormat.ts"),
      path.join(root, "src/lib/adminDashboardPresentation.ts"),
    ],
  }),
);
execFileSync(path.join(root, "node_modules/.bin/tsc"), ["-p", config], {
  cwd: root,
  stdio: "pipe",
});

const presentation = require(
  path.join(compiled, "lib/adminDashboardPresentation.js"),
);

test("describeTodayScheduleItem classifies pickup, return, and same-day bookings in Moscow time", () => {
  // Reference: 2026-06-15 12:00 MSK (09:00 UTC)
  const ref = "2026-06-15T09:00:00Z";

  // Starts 01:00 MSK today (22:00 UTC June 14), ends 15:00 MSK today (12:00 UTC June 15)
  const both = presentation.describeTodayScheduleItem(
    "2026-06-14T22:00:00Z",
    "2026-06-15T12:00:00Z",
    ref,
  );
  assert.equal(both.startsToday, true);
  assert.equal(both.endsToday, true);
  assert.equal(both.label, "Выдача 01:00 · возврат до 15:00");

  // Pickup today 17:00 MSK, return tomorrow
  const pickupOnly = presentation.describeTodayScheduleItem(
    "2026-06-15T14:00:00Z",
    "2026-06-16T14:00:00Z",
    ref,
  );
  assert.equal(pickupOnly.startsToday, true);
  assert.equal(pickupOnly.endsToday, false);
  assert.equal(pickupOnly.label, "Выдача в 17:00");

  // Started yesterday, return today 18:30 MSK
  const returnOnly = presentation.describeTodayScheduleItem(
    "2026-06-13T10:00:00Z",
    "2026-06-15T15:30:00Z",
    ref,
  );
  assert.equal(returnOnly.startsToday, false);
  assert.equal(returnOnly.endsToday, true);
  assert.equal(returnOnly.label, "Возврат до 18:30");
});

test("formatOverdueDuration formats minutes, hours, and days cleanly", () => {
  const ref = "2026-06-15T12:00:00Z";
  assert.equal(
    presentation.formatOverdueDuration("2026-06-15T11:35:00Z", ref),
    "Просрочено на 25 мин",
  );
  assert.equal(
    presentation.formatOverdueDuration("2026-06-15T09:30:00Z", ref),
    "Просрочено на 2 ч 30 мин",
  );
  assert.equal(
    presentation.formatOverdueDuration("2026-06-15T09:00:00Z", ref),
    "Просрочено на 3 ч",
  );
  assert.equal(
    presentation.formatOverdueDuration("2026-06-13T10:00:00Z", ref),
    "Просрочено на 2 д 2 ч",
  );
  assert.equal(
    presentation.formatOverdueDuration("2026-06-14T12:00:00Z", ref),
    "Просрочено на 1 д",
  );
});
