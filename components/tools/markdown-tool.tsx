"use client";

import { memo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { Code2, Download, Eye, PenLine, RotateCcw } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDebounced, usePersistentState } from "@/lib/hooks";
import { cn, downloadBlob } from "@/lib/utils";

const SAMPLE = `# Release notes — v2.0

Welcome to the **Markdown live preview**. It supports *GitHub-flavored Markdown*, including ~~strikethrough~~, autolinks like https://example.com and more.

## ✅ Task list

- [x] Tables and task lists
- [x] Fenced code blocks with syntax highlighting
- [ ] Ship the dark mode easter egg

## 📊 Table

| Tool            | Category  | Client-side |
| :-------------- | :-------: | ----------: |
| JWT decoder     | Security  |         Yes |
| Regex tester    | Text      |         Yes |
| Cron parser     | Utilities |         Yes |

## 💻 Code

\`\`\`ts
export async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
\`\`\`

> **Tip:** your draft is saved locally in this browser, so you can close the tab and come back later.

---

Inline \`code\`, [links](https://example.com) and images all work.
`;

const Preview = memo(function Preview({ source }: { source: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}>
      {source}
    </ReactMarkdown>
  );
});

function countWords(text: string): number {
  return text.trim() === "" ? 0 : text.trim().split(/\s+/).length;
}

export default function MarkdownTool() {
  const [source, setSource] = usePersistentState("devknife:markdown", SAMPLE);
  const [mobileView, setMobileView] = useState<"write" | "preview">("write");
  const debounced = useDebounced(source, 120);
  const previewRef = useRef<HTMLDivElement>(null);

  const words = countWords(source);
  const minutes = Math.max(1, Math.round(words / 230));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          aria-label="Pane"
          className="lg:hidden"
          value={mobileView}
          onChange={setMobileView}
          options={[
            { value: "write", label: "Write" },
            { value: "preview", label: "Preview" },
          ]}
        />
        <p className="text-xs text-muted-foreground">
          {words.toLocaleString()} words · {source.length.toLocaleString()} chars · ~{minutes} min read
        </p>
        <div className="flex flex-wrap items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => setSource(SAMPLE)}>
            <RotateCcw /> Reset
          </Button>
          <Button variant="ghost" size="sm" onClick={() => downloadBlob(source, "document.md", "text/markdown")}>
            <Download /> .md
          </Button>
          <CopyButton value={source} label="Markdown" />
          <CopyButton value={() => previewRef.current?.innerHTML ?? ""} label="HTML" toastLabel="HTML copied" />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className={cn("flex min-h-[560px] flex-col overflow-hidden", mobileView === "preview" && "hidden lg:flex")}>
          <div className="flex items-center gap-2 border-b px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <PenLine className="h-3.5 w-3.5" />
            <label htmlFor="md-editor">Markdown</label>
          </div>
          <textarea
            id="md-editor"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            spellCheck
            className="min-h-[520px] flex-1 resize-none bg-transparent p-4 font-mono text-[13px] leading-6 outline-none placeholder:text-muted-foreground"
            placeholder="Start writing Markdown…"
          />
        </Card>
        <Card className={cn("flex min-h-[560px] flex-col overflow-hidden", mobileView === "write" && "hidden lg:flex")}>
          <div className="flex items-center gap-2 border-b px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <Eye className="h-3.5 w-3.5" /> Preview
            <span className="ml-auto flex items-center gap-1 normal-case tracking-normal">
              <Code2 className="h-3.5 w-3.5" /> GFM
            </span>
          </div>
          <div ref={previewRef} className="md-preview max-h-[720px] flex-1 overflow-y-auto p-5 sm:p-6">
            {debounced.trim() === "" ? (
              <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>
            ) : (
              <Preview source={debounced} />
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
