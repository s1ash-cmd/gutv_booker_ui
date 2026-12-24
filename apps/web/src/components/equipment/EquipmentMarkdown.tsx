"use client";

import ReactMarkdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";

const equipmentMarkdownComponents: Components = {
  img: ({ alt, ...props }) => (
    // biome-ignore lint/performance/noImgElement: Markdown images can use arbitrary remote hosts that Next Image cannot preconfigure.
    <img
      {...props}
      alt={alt ?? ""}
      className="my-4 h-auto max-w-full rounded-md"
      loading="lazy"
      decoding="async"
    />
  ),
  table: ({ children }) => (
    <div className="my-4 max-w-full overflow-x-auto">
      <table className="w-full border-collapse">{children}</table>
    </div>
  ),
};

const remarkPlugins = [remarkGfm, remarkBreaks];

export function EquipmentMarkdown({ content }: { content: string }) {
  return (
    <ReactMarkdown
      components={equipmentMarkdownComponents}
      remarkPlugins={remarkPlugins}
      skipHtml
    >
      {content}
    </ReactMarkdown>
  );
}
