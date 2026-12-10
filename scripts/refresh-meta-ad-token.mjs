#!/usr/bin/env node
/**
 * Exchange a short-lived Meta user token for a ~60-day token, then print it
 * for META_AD_LIBRARY_TOKEN.
 *
 * Usage:
 *   node scripts/refresh-meta-ad-token.mjs <short_lived_user_token>
 *
 * Get the short token from Graph API Explorer with your Meta app selected,
 * User Token, and ads_read (after facebook.com/ID verification).
 * Docs: https://www.facebook.com/ads/library/api/
 */

import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function loadEnv() {
  const path = resolve(process.cwd(), ".env");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 0) continue;
    const key = t.slice(0, i).trim();
    let val = t.slice(i + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadEnv();

const short =
  process.argv[2]?.trim() ||
  process.env.META_SHORT_TOKEN?.trim() ||
  "";
const appId = process.env.META_APP_ID?.trim();
const appSecret = process.env.META_APP_SECRET?.trim();
const ver = process.env.META_GRAPH_VERSION?.trim() || "v21.0";

if (!short) {
  console.error(
    "Pass a short-lived user token:\n  node scripts/refresh-meta-ad-token.mjs <token>",
  );
  process.exit(1);
}
if (!appId || !appSecret) {
  console.error("Set META_APP_ID and META_APP_SECRET in .env first.");
  process.exit(1);
}

const url = new URL(`https://graph.facebook.com/${ver}/oauth/access_token`);
url.searchParams.set("grant_type", "fb_exchange_token");
url.searchParams.set("client_id", appId);
url.searchParams.set("client_secret", appSecret);
url.searchParams.set("fb_exchange_token", short);

const res = await fetch(url);
const json = await res.json();
if (!res.ok || !json.access_token) {
  console.error("Exchange failed:", json.error?.message || JSON.stringify(json));
  process.exit(1);
}

const days =
  typeof json.expires_in === "number"
    ? (json.expires_in / 86400).toFixed(1)
    : "?";
console.log("Long-lived token (~" + days + " days):");
console.log(json.access_token);
console.log("\nPut this in .env as META_AD_LIBRARY_TOKEN=... then restart npm run dev.");
