/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,

  // Static export for GitHub Pages (https://stealth-dev361.github.io/Dev-Knife/)
  output: "export",
  basePath: "/Dev-Knife",
  // assetPrefix has NO trailing slash: Next prepends it to an already-slashed
  // asset path, so "/Dev-Knife" -> /Dev-Knife/_next/... (a trailing slash would
  // produce a broken /Dev-Knife//_next/... double slash).
  assetPrefix: "/Dev-Knife",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
