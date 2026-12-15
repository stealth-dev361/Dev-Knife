"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";

import { ToolSkeleton } from "@/components/tool-skeleton";

/**
 * Maps each tool slug to its lazily-loaded component. This lives in a client
 * module so every tool ships in its own JS chunk: heavy dependencies (faker,
 * highlight.js, jsdiff) only download on the page that needs them.
 */
const loading = () => <ToolSkeleton />;

const TOOL_COMPONENTS: Record<string, ComponentType> = {
  jwt: dynamic(() => import("@/components/tools/jwt-tool"), { loading }),
  "hash-generator": dynamic(() => import("@/components/tools/hash-tool"), { loading }),
  "hash-identifier": dynamic(() => import("@/components/tools/hash-identifier-tool"), { loading }),
  password: dynamic(() => import("@/components/tools/password-tool"), { loading }),
  base64: dynamic(() => import("@/components/tools/base64-tool"), { loading }),
  "url-encoder": dynamic(() => import("@/components/tools/url-tool"), { loading }),
  "json-formatter": dynamic(() => import("@/components/tools/json-tool"), { loading }),
  "diff-checker": dynamic(() => import("@/components/tools/diff-tool"), { loading }),
  "regex-tester": dynamic(() => import("@/components/tools/regex-tool"), { loading }),
  "markdown-preview": dynamic(() => import("@/components/tools/markdown-tool"), { loading }),
  "uuid-generator": dynamic(() => import("@/components/tools/uuid-tool"), { loading }),
  "api-mocker": dynamic(() => import("@/components/tools/api-mocker-tool"), { loading }),
  "cron-parser": dynamic(() => import("@/components/tools/cron-tool"), { loading }),
  "color-tool": dynamic(() => import("@/components/tools/color-tool"), { loading }),
};

export function ToolLoader({ slug }: { slug: string }) {
  const Tool = TOOL_COMPONENTS[slug];
  return Tool ? <Tool /> : null;
}
