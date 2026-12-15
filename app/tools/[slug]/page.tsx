import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ToolShell } from "@/components/tool-shell";
import { ToolLoader } from "@/lib/tool-components";
import { TOOL_DOCS } from "@/lib/tool-docs";
import { TOOLS, getTool } from "@/lib/tools";

interface Props {
  params: { slug: string };
}

export const dynamicParams = false;

export function generateStaticParams() {
  return TOOLS.map((tool) => ({ slug: tool.slug }));
}

export function generateMetadata({ params }: Props): Metadata {
  const tool = getTool(params.slug);
  if (!tool) return {};
  return {
    title: tool.name,
    description: tool.description,
    keywords: tool.keywords,
    alternates: { canonical: `/tools/${tool.slug}` },
    openGraph: { title: tool.name, description: tool.description },
  };
}

export default function ToolPage({ params }: Props) {
  const tool = getTool(params.slug);
  if (!tool) notFound();

  return (
    <ToolShell tool={tool} docs={TOOL_DOCS[tool.slug] ?? []}>
      <ToolLoader slug={tool.slug} />
    </ToolShell>
  );
}
