export type MarkdownPreviewToken =
  | { type: "text"; value: string }
  | { type: "code"; value: string }
  | { type: "strong"; children: MarkdownPreviewToken[] }
  | { type: "em"; children: MarkdownPreviewToken[] }
  | { type: "del"; children: MarkdownPreviewToken[] };

export type MarkdownPreviewLine = MarkdownPreviewToken[];

const ESCAPABLE = new Set(["\\", "`", "*", "_", "~", "[", "]", "(", ")", "#"]);

function pushText(tokens: MarkdownPreviewToken[], value: string) {
  if (!value) return;
  const last = tokens[tokens.length - 1];
  if (last?.type === "text") {
    last.value += value;
  } else {
    tokens.push({ type: "text", value });
  }
}

function isWordChar(char: string | undefined): boolean {
  return Boolean(char && /[\p{L}\p{N}]/u.test(char));
}

function findClosingDelimiter(
  input: string,
  delimiter: string,
  fromIndex: number,
  requireNonWordAfter = false,
): number {
  let index = fromIndex;
  while (index <= input.length - delimiter.length) {
    if (input[index] === "\\") {
      index += 2;
      continue;
    }
    if (
      input.startsWith(delimiter, index) &&
      input[index - 1] !== " " &&
      input[index - 1] !== "\t"
    ) {
      if (
        !requireNonWordAfter ||
        !isWordChar(input[index + delimiter.length])
      ) {
        return index;
      }
    }
    index += 1;
  }
  return -1;
}

function findBracketClose(input: string, openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < input.length; i++) {
    if (input[i] === "\\") {
      i += 1;
      continue;
    }
    if (input[i] === "[") depth += 1;
    else if (input[i] === "]") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findParenClose(input: string, openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < input.length; i++) {
    if (input[i] === "\\") {
      i += 1;
      continue;
    }
    if (input[i] === "(") depth += 1;
    else if (input[i] === ")") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function parseInline(input: string): MarkdownPreviewToken[] {
  const tokens: MarkdownPreviewToken[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    // Escaped markdown punctuation.
    if (ch === "\\" && i + 1 < input.length && ESCAPABLE.has(input[i + 1])) {
      pushText(tokens, input[i + 1]);
      i += 2;
      continue;
    }

    // Inline code: `code`
    if (ch === "`") {
      const end = input.indexOf("`", i + 1);
      if (end > i + 1) {
        tokens.push({ type: "code", value: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Image: ![alt](url) -> alt text
    if (ch === "!" && input[i + 1] === "[") {
      const labelEnd = findBracketClose(input, i + 1);
      if (labelEnd !== -1 && input[labelEnd + 1] === "(") {
        const urlEnd = findParenClose(input, labelEnd + 1);
        if (urlEnd !== -1) {
          pushText(tokens, input.slice(i + 2, labelEnd));
          i = urlEnd + 1;
          continue;
        }
      }
    }

    // Link: [label](url) -> formatted label (cards are already wrapped in <Link>)
    if (ch === "[") {
      const labelEnd = findBracketClose(input, i);
      if (labelEnd !== -1 && input[labelEnd + 1] === "(") {
        const urlEnd = findParenClose(input, labelEnd + 1);
        if (urlEnd !== -1) {
          const inner = parseInline(input.slice(i + 1, labelEnd));
          for (const token of inner) {
            if (token.type === "text") pushText(tokens, token.value);
            else tokens.push(token);
          }
          i = urlEnd + 1;
          continue;
        }
      }
    }

    // Bold + italic: ***text*** or ___text___
    if (
      (input.startsWith("***", i) ||
        (input.startsWith("___", i) && !isWordChar(input[i - 1]))) &&
      input[i + 3] &&
      input[i + 3] !== " " &&
      input[i + 3] !== "\t"
    ) {
      const delim = input.slice(i, i + 3);
      const end = findClosingDelimiter(input, delim, i + 3, delim === "___");
      if (end > i + 3) {
        tokens.push({
          type: "strong",
          children: [
            { type: "em", children: parseInline(input.slice(i + 3, end)) },
          ],
        });
        i = end + 3;
        continue;
      }
    }

    // Bold: **text** or __text__
    if (
      (input.startsWith("**", i) ||
        (input.startsWith("__", i) && !isWordChar(input[i - 1]))) &&
      input[i + 2] &&
      input[i + 2] !== " " &&
      input[i + 2] !== "\t"
    ) {
      const delim = input.slice(i, i + 2);
      const end = findClosingDelimiter(input, delim, i + 2, delim === "__");
      if (end > i + 2) {
        tokens.push({
          type: "strong",
          children: parseInline(input.slice(i + 2, end)),
        });
        i = end + 2;
        continue;
      }
    }

    // Strikethrough: ~~text~~
    if (
      input.startsWith("~~", i) &&
      input[i + 2] &&
      input[i + 2] !== " " &&
      input[i + 2] !== "\t"
    ) {
      const end = findClosingDelimiter(input, "~~", i + 2);
      if (end > i + 2) {
        tokens.push({
          type: "del",
          children: parseInline(input.slice(i + 2, end)),
        });
        i = end + 2;
        continue;
      }
    }

    // Italic: *text* or _text_
    if (
      (ch === "*" || (ch === "_" && !isWordChar(input[i - 1]))) &&
      input[i + 1] &&
      input[i + 1] !== " " &&
      input[i + 1] !== "\t" &&
      input[i + 1] !== ch
    ) {
      const end = findClosingDelimiter(input, ch, i + 1, ch === "_");
      if (end > i + 1) {
        tokens.push({
          type: "em",
          children: parseInline(input.slice(i + 1, end)),
        });
        i = end + 1;
        continue;
      }
    }

    pushText(tokens, ch);
    i += 1;
  }

  return tokens;
}

export function parseMarkdownPreview(text: string): MarkdownPreviewLine[] {
  const normalized = text
    .replace(/\r\n/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
  if (!normalized) return [];

  const lines: MarkdownPreviewLine[] = [];
  for (const rawLine of normalized.split("\n")) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Strip horizontal rules completely.
    if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) continue;

    // Strip leading blockquote markers.
    const withoutQuote = trimmed.replace(/^(?:>\s*)+/, "");

    // ATX headings render bold in card preview.
    const headingMatch = /^#{1,6}\s+(.*)$/.exec(withoutQuote);
    if (headingMatch) {
      const content = headingMatch[1].replace(/\s+#+\s*$/, "").trim();
      if (content) {
        lines.push([{ type: "strong", children: parseInline(content) }]);
      }
      continue;
    }

    // Strip unordered/ordered list prefixes (note: `* ` requires trailing space so `*italic*` is untouched).
    const cleaned = withoutQuote.replace(/^(?:[-*+]\s+|\d+\.\s+)/, "");
    if (!cleaned) continue;

    const tokens = parseInline(cleaned);
    if (tokens.length > 0) lines.push(tokens);
  }

  return lines;
}
