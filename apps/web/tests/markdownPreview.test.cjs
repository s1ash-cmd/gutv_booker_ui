const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { after, test } = require("node:test");
const vm = require("node:vm");

const projectRoot = path.resolve(__dirname, "..");
const compiledDirectory = mkdtempSync(
  path.join(tmpdir(), "gutv-markdown-preview-"),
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
    },
    files: [path.join(projectRoot, "src/lib/markdownPreview.ts")],
  }),
);

execFileSync(
  path.join(projectRoot, "node_modules/.bin/tsc"),
  ["-p", configPath],
  { cwd: projectRoot, stdio: "pipe" },
);

const mod = { exports: {} };
vm.runInNewContext(
  readFileSync(path.join(compiledDirectory, "lib/markdownPreview.js"), "utf8"),
  {
    module: mod,
    exports: mod.exports,
    Set,
    RegExp,
  },
);

const { parseMarkdownPreview } = mod.exports;
const clone = (value) => JSON.parse(JSON.stringify(value));

test("parses bold prefix with punctuation like **ВНИМАНИЕ:**", () => {
  assert.deepEqual(
    clone(parseMarkdownPreview("**ВНИМАНИЕ:** идёт без передатчика.")),
    [
      [
        { type: "strong", children: [{ type: "text", value: "ВНИМАНИЕ:" }] },
        { type: "text", value: " идёт без передатчика." },
      ],
    ],
  );
});

test("parses italic, bold-italic, strikethrough, inline code, links, images, and headings", () => {
  assert.deepEqual(
    clone(
      parseMarkdownPreview(
        "## Комплект\n- *Шнур* и ~~старый~~ `XLR`\n[Инструкция](https://example.com) ![Фото](https://example.com/cable.jpg)",
      ),
    ),
    [
      [{ type: "strong", children: [{ type: "text", value: "Комплект" }] }],
      [
        { type: "em", children: [{ type: "text", value: "Шнур" }] },
        { type: "text", value: " и " },
        { type: "del", children: [{ type: "text", value: "старый" }] },
        { type: "text", value: " " },
        { type: "code", value: "XLR" },
      ],
      [{ type: "text", value: "Инструкция Фото" }],
    ],
  );
});

test("preserves underscores inside words and unclosed markers literally", () => {
  assert.deepEqual(
    clone(parseMarkdownPreview("Sony_FX3_body и **незакрытый")),
    [[{ type: "text", value: "Sony_FX3_body и **незакрытый" }]],
  );
});
