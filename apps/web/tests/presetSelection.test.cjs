const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { after, test } = require("node:test");

const projectRoot = path.resolve(__dirname, "..");
const compiledDir = mkdtempSync(path.join(tmpdir(), "gutv-preset-tests-"));
after(() => rmSync(compiledDir, { recursive: true, force: true }));

const configPath = path.join(compiledDir, "tsconfig.json");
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
      outDir: compiledDir,
      paths: { "@/*": [path.join(projectRoot, "src/*")] },
    },
    files: [
      path.join(projectRoot, "src/lib/presetSelection.ts"),
      path.join(projectRoot, "src/lib/dateFormat.ts"),
      path.join(projectRoot, "src/app/models/equipment/equipment.ts"),
      path.join(projectRoot, "src/lib/roles.ts"),
    ],
  }),
);

execFileSync(
  path.join(projectRoot, "node_modules/.bin/tsc"),
  ["-p", configPath],
  { cwd: projectRoot, stdio: "pipe" },
);

const { EquipmentAccess, EquipmentCategory } = require(
  path.join(compiledDir, "app/models/equipment/equipment.js"),
);
const {
  autoSelectPresetItems,
  evaluatePresetAvailability,
  getPresetItemAccessState,
} = require(path.join(compiledDir, "lib/presetSelection.js"));
const { formatStudioRange } = require(
  path.join(compiledDir, "lib/dateFormat.js"),
);

const opt = (id, available = true, operable = true, archived = false) => ({
  id,
  inventoryNumber: `EQ-${id}`,
  operable,
  available,
  archived,
  conflicts: [],
});

test("autoSelectPresetItems picks free operable items, avoids duplicates in merge mode, and enforces Ronin access", () => {
  const items = [
    {
      eqModelId: 1,
      quantity: 2,
      modelName: "Sony FX3",
      modelCategory: EquipmentCategory.Camera,
      modelAccess: EquipmentAccess.User,
      itemsCount: 4,
    },
    {
      eqModelId: 2,
      quantity: 1,
      modelName: "DJI Ronin",
      modelCategory: EquipmentCategory.Other,
      modelAccess: EquipmentAccess.Ronin,
      itemsCount: 1,
    },
    {
      eqModelId: 3,
      quantity: 2,
      modelName: "Rode Mic",
      modelCategory: EquipmentCategory.Sound,
      modelAccess: EquipmentAccess.Osnova,
      itemsCount: 2,
    },
  ];

  const optionsByModel = {
    1: [
      opt(10, false), // busy
      opt(11, true, false), // broken
      opt(12, true), // free, already in cart
      opt(13, true), // free, fresh
      opt(14, true), // free, fresh
    ],
    2: [opt(20, true)],
    3: [opt(30, true), opt(31, false)],
  };

  // Regular User merging into cart that already holds unit 12.
  const userMerge = autoSelectPresetItems(items, optionsByModel, {
    userRole: "User",
    existingCartIdsByModel: { 1: [12] },
    replaceCart: false,
  });
  assert.deepEqual(userMerge[1], [13, 14]); // fresh units preferred over 12
  assert.deepEqual(userMerge[2], []); // Ronin blocked for regular User
  assert.deepEqual(userMerge[3], [30]); // Osnova selectable (partial: 1 of 2 free)

  // Replace mode ignores existing cart and takes units in order.
  const roninReplace = autoSelectPresetItems(items, optionsByModel, {
    userRole: "Ronin",
    existingCartIdsByModel: { 1: [12] },
    replaceCart: true,
  });
  assert.deepEqual(roninReplace[1], [12, 13]);
  assert.deepEqual(roninReplace[2], [20]);
  assert.deepEqual(roninReplace[3], [30]);
});

test("getPresetItemAccessState classifies access restrictions accurately", () => {
  assert.equal(
    getPresetItemAccessState(EquipmentAccess.Ronin, "User"),
    "roninBlocked",
  );
  assert.equal(
    getPresetItemAccessState(EquipmentAccess.Ronin, "Osnova"),
    "roninBlocked",
  );
  assert.equal(
    getPresetItemAccessState(EquipmentAccess.Ronin, "Ronin"),
    "allowed",
  );
  assert.equal(
    getPresetItemAccessState(EquipmentAccess.Ronin, "Admin"),
    "allowed",
  );
  assert.equal(
    getPresetItemAccessState(EquipmentAccess.Osnova, "User"),
    "osnovaWarning",
  );
  assert.equal(
    getPresetItemAccessState(EquipmentAccess.Osnova, "Osnova"),
    "allowed",
  );
});

test("evaluatePresetAvailability summarizes free, partial, and busy presets", () => {
  const preset = {
    id: 1,
    name: "Интервью",
    description: "",
    defaultReason: null,
    isStudio: true,
    sortOrder: 0,
    createdAt: "2027-01-01T00:00:00Z",
    updatedAt: "2027-01-01T00:00:00Z",
    items: [
      {
        eqModelId: 1,
        quantity: 2,
        modelName: "Cam",
        modelCategory: EquipmentCategory.Camera,
        modelAccess: EquipmentAccess.User,
        itemsCount: 3,
      },
      {
        eqModelId: 2,
        quantity: 1,
        modelName: "Mic",
        modelCategory: EquipmentCategory.Sound,
        modelAccess: EquipmentAccess.User,
        itemsCount: 2,
      },
    ],
  };

  assert.deepEqual(
    evaluatePresetAvailability(
      preset,
      new Map([
        [1, 2],
        [2, 2],
      ]),
    ),
    {
      requestedUnits: 3,
      availableUnits: 3,
      shortageModels: 0,
      status: "allFree",
    },
  );

  assert.deepEqual(
    evaluatePresetAvailability(
      preset,
      new Map([
        [1, 1],
        [2, 0],
      ]),
    ),
    {
      requestedUnits: 3,
      availableUnits: 1,
      shortageModels: 2,
      status: "partial",
    },
  );

  assert.deepEqual(evaluatePresetAvailability(preset, new Map()), {
    requestedUnits: 3,
    availableUnits: 0,
    shortageModels: 2,
    status: "noneFree",
  });
});

test("formatStudioRange formats same-day and multi-day MSK intervals", () => {
  const sameDay = formatStudioRange(
    "2027-05-10T07:00:00Z",
    "2027-05-10T11:30:00Z",
  );
  assert.match(sameDay, /10:00–14:30 МСК/);

  const multiDay = formatStudioRange(
    "2027-05-10T07:00:00Z",
    "2027-05-11T15:00:00Z",
  );
  assert.match(multiDay, /10:00/);
  assert.match(multiDay, /18:00 МСК/);
});
