export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface HSL {
  h: number;
  s: number;
  l: number;
}

export interface HSV {
  h: number;
  s: number;
  v: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round = (v: number, digits = 0) => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};

export function rgbToHex({ r, g, b }: RGB): string {
  return `#${[r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("")}`;
}

export function hexToRgb(hex: string): RGB | null {
  let h = hex.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3,4}$/i.test(h)) h = h.slice(0, 3).split("").map((c) => c + c).join("");
  if (/^[0-9a-f]{8}$/i.test(h)) h = h.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return { h: round(h, 1), s: round(s * 100, 1), l: round(l * 100, 1) };
}

export function hslToRgb({ h, s, l }: HSL): RGB {
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const k = (n: number) => (n + ((h % 360) + 360) % 360 / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255) };
}

export function rgbToHsv({ r, g, b }: RGB): HSV {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h: round(h, 1), s: round(max === 0 ? 0 : (d / max) * 100, 1), v: round(max * 100, 1) };
}

/** Parse #hex, rgb(), rgba(), hsl(), hsla() or bare hex. */
export function parseColor(input: string): RGB | null {
  const value = input.trim().toLowerCase();
  if (value === "") return null;
  const hex = hexToRgb(value);
  if (hex) return hex;

  const nums = (s: string) => s.split(/[\s,/]+/).filter(Boolean).map((p) => parseFloat(p));
  const rgbMatch = /^rgba?\(([^)]+)\)$/.exec(value);
  if (rgbMatch) {
    const [r, g, b] = nums(rgbMatch[1]);
    if ([r, g, b].some((n) => n === undefined || Number.isNaN(n))) return null;
    return { r: clamp(r, 0, 255), g: clamp(g, 0, 255), b: clamp(b, 0, 255) };
  }
  const hslMatch = /^hsla?\(([^)]+)\)$/.exec(value);
  if (hslMatch) {
    const [h, s, l] = nums(hslMatch[1].replace(/deg|%/g, ""));
    if ([h, s, l].some((n) => n === undefined || Number.isNaN(n))) return null;
    return hslToRgb({ h, s, l });
  }
  return null;
}

/** WCAG 2.x relative luminance. */
export function luminance({ r, g, b }: RGB): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: RGB, b: RGB): number {
  const la = luminance(a);
  const lb = luminance(b);
  return round((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05), 2);
}

export function readableTextColor(bg: RGB): string {
  return contrastRatio(bg, { r: 255, g: 255, b: 255 }) >= contrastRatio(bg, { r: 9, g: 9, b: 11 }) ? "#ffffff" : "#09090b";
}

export function mix(a: RGB, b: RGB, amount: number): RGB {
  return {
    r: Math.round(a.r + (b.r - a.r) * amount),
    g: Math.round(a.g + (b.g - a.g) * amount),
    b: Math.round(a.b + (b.b - a.b) * amount),
  };
}

const rotate = (hsl: HSL, deg: number): RGB => hslToRgb({ ...hsl, h: (hsl.h + deg + 360) % 360 });

export type HarmonyKind = "complementary" | "analogous" | "triadic" | "split" | "tetradic";

export const HARMONIES: { id: HarmonyKind; label: string; description: string; offsets: number[] }[] = [
  { id: "complementary", label: "Complementary", description: "Opposite on the wheel (180°) — maximum contrast.", offsets: [0, 180] },
  { id: "analogous", label: "Analogous", description: "Neighbours (±30°) — calm and cohesive.", offsets: [-60, -30, 0, 30, 60] },
  { id: "triadic", label: "Triadic", description: "Three evenly spaced hues (120°) — vibrant but balanced.", offsets: [0, 120, 240] },
  { id: "split", label: "Split complementary", description: "Base + the two hues adjacent to its complement.", offsets: [0, 150, 210] },
  { id: "tetradic", label: "Tetradic", description: "Two complementary pairs (90°) — rich, needs a dominant colour.", offsets: [0, 90, 180, 270] },
];

export function harmony(base: RGB, offsets: number[]): string[] {
  const hsl = rgbToHsl(base);
  return offsets.map((o) => rgbToHex(rotate(hsl, o)));
}

export const SHADE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;

/** Tailwind-style 50–950 scale: tints mix toward white, shades toward near-black. */
export function shadeScale(base: RGB): { step: number; hex: string }[] {
  const white = { r: 255, g: 255, b: 255 };
  const black = { r: 8, g: 8, b: 12 };
  const amounts: Record<number, [RGB, number]> = {
    50: [white, 0.95], 100: [white, 0.87], 200: [white, 0.72], 300: [white, 0.52], 400: [white, 0.26],
    500: [white, 0], 600: [black, 0.16], 700: [black, 0.33], 800: [black, 0.5], 900: [black, 0.64], 950: [black, 0.78],
  };
  return SHADE_STEPS.map((step) => {
    const [target, amount] = amounts[step];
    return { step, hex: rgbToHex(mix(base, target, amount)) };
  });
}

/**
 * Extract a palette with k-means clustering in RGB space.
 * Pixels are sampled from a down-scaled canvas so this stays fast on huge photos.
 */
export function extractPalette(data: Uint8ClampedArray, k: number): { hex: string; share: number }[] {
  const pixels: [number, number, number][] = [];
  const stride = Math.max(1, Math.floor(data.length / 4 / 6000));
  for (let i = 0; i < data.length; i += 4 * stride) {
    if (data[i + 3] < 128) continue; // skip transparent pixels
    pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  if (pixels.length === 0) return [];
  const clusters = Math.min(k, pixels.length);

  const dist = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  // k-means++ initialisation: spread starting centroids apart.
  const centroids: number[][] = [pixels[Math.floor(Math.random() * pixels.length)].slice()];
  while (centroids.length < clusters) {
    const weights = pixels.map((p) => Math.min(...centroids.map((c) => dist(p, c))));
    const total = weights.reduce((s, w) => s + w, 0);
    if (total === 0) break;
    let r = Math.random() * total;
    let idx = 0;
    while (r > weights[idx] && idx < weights.length - 1) r -= weights[idx++];
    centroids.push(pixels[idx].slice());
  }

  const assignment = new Array<number>(pixels.length).fill(0);
  for (let iter = 0; iter < 12; iter++) {
    let moved = false;
    for (let i = 0; i < pixels.length; i++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const d = dist(pixels[i], centroids[c]);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      if (assignment[i] !== best) {
        assignment[i] = best;
        moved = true;
      }
    }
    const sums = centroids.map(() => [0, 0, 0, 0]);
    pixels.forEach((p, i) => {
      const s = sums[assignment[i]];
      s[0] += p[0];
      s[1] += p[1];
      s[2] += p[2];
      s[3]++;
    });
    sums.forEach((s, c) => {
      if (s[3] > 0) centroids[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
    if (!moved && iter > 0) break;
  }

  const counts = centroids.map(() => 0);
  assignment.forEach((a) => counts[a]++);
  return centroids
    .map((c, i) => ({ hex: rgbToHex({ r: c[0], g: c[1], b: c[2] }), share: counts[i] / pixels.length }))
    .filter((c) => c.share > 0)
    .sort((a, b) => b.share - a.share);
}
