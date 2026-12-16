/**
 * Site-wide configuration. Edit this file to make the project yours —
 * nothing else in the codebase hardcodes a name, handle or URL.
 */
export const siteConfig = {
  name: "DevKnife",
  tagline: "The developer's Swiss Army knife",
  description:
    "A fast, private toolbox for developers: JWT, hashing, Base64, regex, JSON, cron, colors and more. No signup, no tracking — everything runs in your browser.",
  /** Public URL of the deployed site (used for the sitemap and metadata). */
  url: "https://stealth-dev361.github.io/Dev-Knife",
  /** Credits shown in the footer: "Built by {author.name}". */
  authors: [
    { name: "Stealth Dev", url: "https://github.com/stealth-dev361" },
  ],
  links: {
    /** Replace with your repository URL. */
    github: "https://github.com/stealth-dev361",
  },
} as const;

export type SiteConfig = typeof siteConfig;
