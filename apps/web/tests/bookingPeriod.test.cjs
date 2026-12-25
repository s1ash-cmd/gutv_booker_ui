const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { after, test } = require("node:test");
const vm = require("node:vm");

const projectRoot = path.resolve(__dirname, "..");
const compiledDirectory = mkdtempSync(
  path.join(tmpdir(), "gutv-booking-period-"),
);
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
      typeRoots: [path.join(projectRoot, "node_modules/@types")],
      types: ["node"],
      rootDir: path.join(projectRoot, "src"),
      outDir: compiledDirectory,
      paths: { "@/*": [path.join(projectRoot, "src/*")] },
    },
    files: [
      path.join(projectRoot, "src/lib/bookingPeriod.ts"),
      path.join(projectRoot, "src/lib/bookingPresentation.ts"),
      path.join(projectRoot, "src/lib/dateFormat.ts"),
      path.join(projectRoot, "src/app/models/booking/booking.ts"),
    ],
  }),
);

execFileSync(
  path.join(projectRoot, "node_modules/.bin/tsc"),
  ["-p", configPath],
  { cwd: projectRoot, stdio: "pipe" },
);

function loadCompiled(relativePath, mocks = {}) {
  const mod = { exports: {} };
  vm.runInNewContext(
    readFileSync(path.join(compiledDirectory, relativePath), "utf8"),
    {
      module: mod,
      exports: mod.exports,
      require(name) {
        if (name in mocks) return mocks[name];
        throw new Error(`Unexpected dependency: ${name}`);
      },
      Date,
      Intl,
      Math,
      Number,
      String,
    },
  );
  return mod.exports;
}

const dateFormat = loadCompiled("lib/dateFormat.js");
const bookingPresentation = loadCompiled("lib/bookingPresentation.js", {
  "@/app/models/booking/booking": {},
  "@/lib/dateFormat": dateFormat,
});
const bookingPeriod = loadCompiled("lib/bookingPeriod.js", {
  "@/lib/bookingPresentation": bookingPresentation,
  "@/lib/dateFormat": dateFormat,
});

test("parseBookingInterval enforces valid Moscow period ordering", () => {
  assert.equal(
    bookingPeriod.parseBookingInterval({ startTime: "", endTime: "" }),
    null,
  );
  assert.equal(
    bookingPeriod.parseBookingInterval({
      startTime: "2026-10-10T18:00",
      endTime: "2026-10-10T10:00",
    }),
    null,
  );
  const parsed = bookingPeriod.parseBookingInterval({
    startTime: "2026-10-10T10:00",
    endTime: "2026-10-10T18:00",
  });
  assert.equal(parsed.start, "2026-10-10T07:00:00.000Z");
  assert.equal(parsed.end, "2026-10-10T15:00:00.000Z");
});

test("formatBookingDuration renders concise Russian durations", () => {
  const base = Date.parse("2026-10-10T07:00:00.000Z");
  assert.equal(
    bookingPeriod.formatBookingDuration(base, base + 45 * 60_000),
    "45 мин",
  );
  assert.equal(
    bookingPeriod.formatBookingDuration(base, base + 8 * 60 * 60_000),
    "8 ч",
  );
  assert.equal(
    bookingPeriod.formatBookingDuration(base, base + 2.5 * 60 * 60_000),
    "2 ч 30 мин",
  );
  assert.equal(
    bookingPeriod.formatBookingDuration(base, base + 54 * 60 * 60_000),
    "2 дня 6 ч",
  );
});

test("getShortNoticeWarning flags past starts and periods under 72 hours", () => {
  const now = Date.parse("2026-10-10T12:00:00.000Z");
  assert.match(
    bookingPeriod.getShortNoticeWarning(now - 60_000, now),
    /прошлом/,
  );
  assert.match(
    bookingPeriod.getShortNoticeWarning(now + 71 * 3600_000, now),
    /меньше 3 дней/,
  );
  assert.equal(
    bookingPeriod.getShortNoticeWarning(now + 72 * 3600_000, now),
    null,
  );
});

test("buildBookingPeriodPreset computes Moscow presets including rule-compliant +3 days", () => {
  // Friday 2026-10-09 15:00 MSK = 12:00 UTC
  const fridayAfternoon = new Date("2026-10-09T12:00:00.000Z");

  assert.deepEqual(
    { ...bookingPeriod.buildBookingPeriodPreset("today", fridayAfternoon) },
    { startTime: "2026-10-09T10:00", endTime: "2026-10-09T18:00" },
  );
  assert.deepEqual(
    { ...bookingPeriod.buildBookingPeriodPreset("tomorrow", fridayAfternoon) },
    { startTime: "2026-10-10T10:00", endTime: "2026-10-10T18:00" },
  );
  assert.deepEqual(
    { ...bookingPeriod.buildBookingPeriodPreset("weekend", fridayAfternoon) },
    { startTime: "2026-10-10T10:00", endTime: "2026-10-11T18:00" },
  );

  // At 15:00 MSK Friday, Monday 10:00 MSK is only 67h away (<72h), so +3 days shifts to Tuesday 10:00 MSK.
  const rulePreset = bookingPeriod.buildBookingPeriodPreset(
    "in3days",
    fridayAfternoon,
  );
  assert.deepEqual(
    { ...rulePreset },
    {
      startTime: "2026-10-13T10:00",
      endTime: "2026-10-13T18:00",
    },
  );
  const parsed = bookingPeriod.parseBookingInterval(rulePreset);
  assert.equal(
    bookingPeriod.getShortNoticeWarning(
      parsed.startMs,
      fridayAfternoon.getTime(),
    ),
    null,
  );

  // At 08:00 MSK Friday (05:00 UTC), Monday 10:00 MSK is 74h away (>=72h).
  const fridayMorning = new Date("2026-10-09T05:00:00.000Z");
  assert.deepEqual(
    { ...bookingPeriod.buildBookingPeriodPreset("in3days", fridayMorning) },
    { startTime: "2026-10-12T10:00", endTime: "2026-10-12T18:00" },
  );

  // Overnight times (e.g. 20:00 -> 10:00) stay valid on single-day presets by resetting to defaults,
  // while multi-day weekend preset keeps the user's times.
  assert.deepEqual(
    {
      ...bookingPeriod.buildBookingPeriodPreset(
        "tomorrow",
        fridayAfternoon,
        "20:00",
        "10:00",
      ),
    },
    { startTime: "2026-10-10T10:00", endTime: "2026-10-10T18:00" },
  );
  assert.deepEqual(
    {
      ...bookingPeriod.buildBookingPeriodPreset(
        "weekend",
        fridayAfternoon,
        "20:00",
        "10:00",
      ),
    },
    { startTime: "2026-10-10T20:00", endTime: "2026-10-11T10:00" },
  );
});
