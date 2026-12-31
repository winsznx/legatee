import { site } from "../content/copy";

export function siteUrl(): string {
  if (process.env.VERCEL_ENV === "production") return site.url;
  return process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000";
}
