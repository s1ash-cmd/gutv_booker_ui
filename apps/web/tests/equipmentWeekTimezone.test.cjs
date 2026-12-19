const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { after, test } = require("node:test");

const root = path.resolve(__dirname, "..");
const compiled = mkdtempSync(path.join(tmpdir(), "gutv-eq-week-tz-"));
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
      path.join(root, "src/components/calendar/EquipmentWeek.tsx"),
      path.join(root, "src/lib/dateFormat.ts"),
    ],
  }),
);
execFileSync(path.join(root, "node_modules/.bin/tsc"), ["-p", config], {
  cwd: root,
  stdio: "pipe",
});

test("EquipmentWeek bar labels display Moscow time (UTC+3) even when browser TZ is Europe/Berlin", () => {
  const runner = `
    const { readFileSync } = require("node:fs");
    const path = require("node:path");
    const vm = require("node:vm");
    const compiled = ${JSON.stringify(compiled)};
    const dateFormatModule = { exports: {} };
    vm.runInNewContext(
      readFileSync(path.join(compiled, "lib/dateFormat.js"), "utf8"),
      { module: dateFormatModule, exports: dateFormatModule.exports, Date, Intl },
    );
    const jsx = (type, props, key) => ({ type, props, key });
    const weekModule = { exports: {} };
    vm.runInNewContext(
      readFileSync(path.join(compiled, "components/calendar/EquipmentWeek.js"), "utf8"),
      {
        module: weekModule,
        exports: weekModule.exports,
        Date,
        Intl,
        Math,
        Array,
        require(name) {
          if (name === "react")
            return {
              Fragment: "Fragment",
              useLayoutEffect: () => {},
              useRef: (v) => ({ current: v }),
            };
          if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
          if (name === "date-fns")
            return {
              format: () => "19",
              isToday: () => false,
              isWeekend: () => false,
            };
          if (name === "date-fns/locale") return { ru: {} };
          if (name === "@/lib/bookingPresentation")
            return { bookingStatusNames: { Approved: "Одобрено" } };
          if (name === "@/lib/dateFormat") return dateFormatModule.exports;
          if (name === "@/lib/utils")
            return { cn: (...parts) => parts.filter(Boolean).join(" ") };
          throw new Error("Unexpected dependency: " + name);
        },
      },
    );
    const days = Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 14 + i));
    const tree = weekModule.exports.EquipmentWeek({
      days,
      units: [{ modelName: "Sony FX3", inventoryNumber: "FX3-1", category: "Camera", operable: true }],
      bookings: [
        {
          id: 1,
          status: "Approved",
          userName: "Анна",
          startTime: "2026-12-19T09:00:00Z",
          endTime: "2026-12-19T11:30:00Z",
          reason: "Съемка",
          equipment: [{ inventoryNumber: "FX3-1", modelName: "Sony FX3" }],
        },
      ],
      busy: false,
      emptyMessage: "",
      compact: false,
      categoryLabels: { Camera: "Камеры" },
      selectedId: null,
      onSelect: () => {},
    });
    function collectText(node) {
      if (node == null || typeof node === "boolean") return [];
      if (Array.isArray(node)) return node.flatMap(collectText);
      if (typeof node !== "object") return [String(node)];
      return collectText(node.props && node.props.children);
    }
    const rendered = collectText(tree).join("");
    process.stdout.write(JSON.stringify({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone, rendered }));
  `;

  const output = execFileSync(process.execPath, ["-e", runner], {
    env: { ...process.env, TZ: "Europe/Berlin" },
    encoding: "utf8",
  });
  const parsed = JSON.parse(output);
  assert.equal(parsed.tz, "Europe/Berlin");
  assert.match(parsed.rendered, /12:00–14:30/);
  assert.doesNotMatch(parsed.rendered, /10:00/);
});
