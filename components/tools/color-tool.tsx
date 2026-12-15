"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ImageIcon, Shuffle, X } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { FileDrop } from "@/components/file-drop";
import { Panel, StatusLine } from "@/components/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  HARMONIES,
  contrastRatio,
  extractPalette,
  harmony,
  hexToRgb,
  parseColor,
  readableTextColor,
  rgbToHex,
  rgbToHsl,
  rgbToHsv,
  shadeScale,
  type RGB,
} from "@/lib/color";
import { useCopy } from "@/lib/hooks";
import { cn } from "@/lib/utils";

function Swatch({ hex, label, onSelect, size = "default" }: { hex: string; label?: string; onSelect?: (hex: string) => void; size?: "default" | "lg" }) {
  const { copied, copy } = useCopy();
  const rgb = hexToRgb(hex) ?? { r: 0, g: 0, b: 0 };
  const fg = readableTextColor(rgb);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <button
        type="button"
        onClick={() => void copy(hex, `${hex} copied`)}
        onDoubleClick={() => onSelect?.(hex)}
        aria-label={`Copy ${hex}${label ? ` (${label})` : ""}`}
        title={onSelect ? "Click to copy · double-click to use as base" : "Click to copy"}
        className={cn(
          "group relative w-full overflow-hidden rounded-lg border border-black/10 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:border-white/10",
          size === "lg" ? "h-20" : "h-14",
        )}
        style={{ backgroundColor: hex }}
      >
        <span
          className={cn("absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100", copied && "opacity-100")}
          style={{ color: fg }}
        >
          {copied ? <Check className="h-4 w-4" strokeWidth={3} /> : <span className="font-mono text-[11px] font-medium">Copy</span>}
        </span>
      </button>
      <div className="flex items-baseline justify-between gap-1 px-0.5">
        <span className="truncate font-mono text-xs">{hex}</span>
        {label && <span className="shrink-0 text-[11px] text-muted-foreground">{label}</span>}
      </div>
    </div>
  );
}

function ContrastBadge({ ratio }: { ratio: number }) {
  const level = ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : ratio >= 3 ? "AA Large" : "Fail";
  return <Badge variant={level === "Fail" ? "destructive" : level === "AA Large" ? "warning" : "default"}>{level}</Badge>;
}

function ImagePalette({ onSelect }: { onSelect: (hex: string) => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [count, setCount] = useState(6);
  const [palette, setPalette] = useState<{ hex: string; share: number }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => () => {
    if (src) URL.revokeObjectURL(src);
  }, [src]);

  const analyse = useCallback((img: HTMLImageElement, k: number) => {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 160 / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      setError("Canvas is not available in this browser");
      return;
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    setPalette(extractPalette(data, k));
  }, []);

  useEffect(() => {
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) analyse(imgRef.current, count);
  }, [count, analyse]);

  const load = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file (PNG, JPEG, WebP, GIF, SVG…)");
      return;
    }
    setError(null);
    setPalette(null);
    setSrc(URL.createObjectURL(file));
  };

  if (!src) {
    return (
      <div className="flex flex-col gap-3">
        <FileDrop onFile={load} accept="image/*" title="Drop an image to extract its palette" />
        {error && <StatusLine tone="error">{error}</StatusLine>}
      </div>
    );
  }

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,280px)_1fr]">
      <div className="flex flex-col gap-3">
        <div className="relative overflow-hidden rounded-xl border bg-muted/30">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={src}
            alt="Uploaded image"
            className="max-h-72 w-full object-contain"
            onLoad={(e) => analyse(e.currentTarget, count)}
            onError={() => setError("Couldn't read that image")}
          />
          <Button
            variant="secondary"
            size="icon-sm"
            className="absolute right-2 top-2"
            aria-label="Remove image"
            onClick={() => {
              setSrc(null);
              setPalette(null);
            }}
          >
            <X />
          </Button>
        </div>
        <Panel title={`Colors · ${count}`}>
          <Slider aria-label="Number of colors" min={3} max={10} step={1} value={[count]} onValueChange={([v]) => setCount(v)} />
        </Panel>
      </div>
      <div className="flex flex-col gap-3">
        {error && <StatusLine tone="error">{error}</StatusLine>}
        {palette === null ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {Array.from({ length: count }, (_, i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </div>
        ) : (
          <>
            <div className="flex h-10 overflow-hidden rounded-lg border">
              {palette.map((c) => (
                <div key={c.hex} style={{ backgroundColor: c.hex, flexGrow: c.share }} title={`${c.hex} · ${Math.round(c.share * 100)}%`} />
              ))}
            </div>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {palette.map((c) => (
                <Swatch key={c.hex} hex={c.hex} label={`${Math.round(c.share * 100)}%`} onSelect={onSelect} size="lg" />
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <CopyButton value={() => palette.map((c) => c.hex).join(", ")} label="Copy HEX list" variant="secondary" />
              <CopyButton
                value={() => `:root {\n${palette.map((c, i) => `  --palette-${i + 1}: ${c.hex};`).join("\n")}\n}`}
                label="Copy CSS variables"
                variant="secondary"
              />
            </div>
            <p className="text-xs text-muted-foreground">Double-click a swatch to use it as the base color above.</p>
          </>
        )}
      </div>
    </div>
  );
}

export default function ColorTool() {
  const [input, setInput] = useState("#2ee59d");
  const [rgb, setRgb] = useState<RGB>({ r: 46, g: 229, b: 157 });
  const parsedOk = parseColor(input) !== null;

  const setFromString = (value: string) => {
    setInput(value);
    const parsed = parseColor(value);
    if (parsed) setRgb({ r: Math.round(parsed.r), g: Math.round(parsed.g), b: Math.round(parsed.b) });
  };

  const hex = rgbToHex(rgb);
  const hsl = rgbToHsl(rgb);
  const hsv = rgbToHsv(rgb);
  const fg = readableTextColor(rgb);
  const onWhite = contrastRatio(rgb, { r: 255, g: 255, b: 255 });
  const onBlack = contrastRatio(rgb, { r: 0, g: 0, b: 0 });

  const formats = [
    { label: "HEX", value: hex },
    { label: "RGB", value: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` },
    { label: "HSL", value: `hsl(${Math.round(hsl.h)}, ${Math.round(hsl.s)}%, ${Math.round(hsl.l)}%)` },
    { label: "HSV", value: `hsv(${Math.round(hsv.h)}, ${Math.round(hsv.s)}%, ${Math.round(hsv.v)}%)` },
    { label: "CSS var (shadcn)", value: `${Math.round(hsl.h)} ${Math.round(hsl.s)}% ${Math.round(hsl.l)}%` },
    { label: "Tailwind", value: `bg-[${hex}]` },
  ];

  const shades = useMemo(() => shadeScale(rgb), [rgb]);
  const random = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(3));
    const next = rgbToHex({ r: bytes[0], g: bytes[1], b: bytes[2] });
    setFromString(next);
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <div
            className="relative flex h-44 flex-col justify-between rounded-xl border p-4 shadow-lg transition-colors duration-300"
            style={{ backgroundColor: hex, color: fg }}
          >
            <div className="flex items-start justify-between">
              <span className="font-mono text-2xl font-semibold tracking-tight">{hex.toUpperCase()}</span>
              <label
                className="relative h-9 w-9 cursor-pointer overflow-hidden rounded-lg border-2 shadow-sm transition-transform hover:scale-105 focus-within:ring-2 focus-within:ring-ring"
                style={{ borderColor: fg }}
                title="Open color picker"
              >
                <span className="sr-only">Pick a color</span>
                <input
                  type="color"
                  value={hex}
                  onChange={(e) => setFromString(e.target.value)}
                  className="absolute -inset-2 z-10 h-[200%] w-[200%] cursor-pointer opacity-0"
                />
                <span className="absolute inset-0" style={{ background: "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)" }} />
              </label>
            </div>
            <span className="text-sm opacity-80">Aa — The quick brown fox</span>
          </div>
          <div className="flex gap-2">
            <label htmlFor="color-input" className="sr-only">
              Color value
            </label>
            <Input
              id="color-input"
              value={input}
              onChange={(e) => setFromString(e.target.value)}
              placeholder="#hex, rgb(), hsl()"
              className="font-mono"
              spellCheck={false}
              aria-invalid={!parsedOk}
            />
            <Button variant="outline" size="icon" onClick={random} aria-label="Random color">
              <Shuffle />
            </Button>
          </div>
          {!parsedOk && <p className="text-xs text-destructive">Couldn&apos;t parse that color — try #ff8800, rgb(255,136,0) or hsl(32,100%,50%).</p>}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card className="divide-y overflow-hidden">
            {formats.map((f) => (
              <div key={f.label} className="group flex items-center gap-3 px-4 py-2.5">
                <span className="w-24 shrink-0 text-xs font-medium uppercase tracking-wider text-muted-foreground sm:w-32">{f.label}</span>
                <code className="min-w-0 flex-1 truncate font-mono text-sm">{f.value}</code>
                <CopyButton value={f.value} toastLabel={`${f.label} copied`} />
              </div>
            ))}
          </Card>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { bg: "#ffffff", label: "On white", ratio: onWhite },
              { bg: "#000000", label: "On black", ratio: onBlack },
            ].map((c) => (
              <Card key={c.label} className="flex items-center gap-3 p-3">
                <div className="flex h-10 w-14 items-center justify-center rounded-md border text-sm font-semibold" style={{ backgroundColor: c.bg, color: hex }}>
                  Aa
                </div>
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground">{c.label}</p>
                  <p className="font-mono text-sm">{c.ratio.toFixed(2)}:1</p>
                </div>
                <ContrastBadge ratio={c.ratio} />
              </Card>
            ))}
          </div>
        </div>
      </div>

      <Tabs defaultValue="harmonies">
        <TabsList>
          <TabsTrigger value="harmonies">Harmonies</TabsTrigger>
          <TabsTrigger value="shades">Shades</TabsTrigger>
          <TabsTrigger value="image">
            <ImageIcon /> From image
          </TabsTrigger>
        </TabsList>

        <TabsContent value="harmonies" className="flex flex-col gap-6">
          {HARMONIES.map((h) => {
            const colors = harmony(rgb, h.offsets);
            return (
              <section key={h.id} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-medium">{h.label}</h3>
                    <p className="text-xs text-muted-foreground">{h.description}</p>
                  </div>
                  <CopyButton value={colors.join(", ")} label="Copy all" />
                </div>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                  {colors.map((c, i) => (
                    <Swatch key={`${c}-${i}`} hex={c} label={`${h.offsets[i] > 0 ? "+" : ""}${h.offsets[i]}°`} onSelect={setFromString} />
                  ))}
                </div>
              </section>
            );
          })}
          <p className="text-xs text-muted-foreground">Click a swatch to copy · double-click to make it the base color.</p>
        </TabsContent>

        <TabsContent value="shades" className="flex flex-col gap-4">
          <div className="grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-11">
            {shades.map((s) => (
              <Swatch key={s.step} hex={s.hex} label={String(s.step)} onSelect={setFromString} />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyButton
              value={() => `:root {\n${shades.map((s) => `  --color-${s.step}: ${s.hex};`).join("\n")}\n}`}
              label="Copy CSS variables"
              variant="secondary"
            />
            <CopyButton
              value={() => `brand: {\n${shades.map((s) => `  ${s.step}: "${s.hex}",`).join("\n")}\n}`}
              label="Copy Tailwind config"
              variant="secondary"
            />
          </div>
        </TabsContent>

        <TabsContent value="image">
          <ImagePalette onSelect={setFromString} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
