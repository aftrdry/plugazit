// fetch-og-image: finds a product image on a maker's page for a card that has none (app.js
// fetchOfficialProductImage). Deployed version 2 was not in the repo; this is that code with the
// image picker fixed (2026-12-13):
// - keywords ("ui", "main", "view", ...) are matched on whole words of the file name and alt text only,
//   not on the full URL: "main.manda-audio.com/images/flag_en.png" scored as a "main" UI shot and the
//   MT Power Drum Kit card showed a US/UK flag;
// - flags, language switches, sprites, payment marks and tiny sized images are skipped;
// - an <img> must match the product (slug token in file name or alt) to beat the page's og:image.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}

function resolveAbsoluteUrl(baseUrl: string, rawPath: string): string {
  try {
    return new URL(rawPath.replace(/&amp;/gi, "&"), baseUrl).href.replace(/^http:\/\//i, "https://");
  } catch {
    return "";
  }
}

function fileNameOf(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname.split("/").pop() || "").toLowerCase();
  } catch {
    return "";
  }
}

// Words of a file name or alt text: "SSD_free-v2.png" -> ["ssd", "free", "v2", "png"].
function wordsOf(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

const BLOCK_WORDS = new Set([
  "logo", "logos", "icon", "icons", "favicon", "avatar", "badge", "spinner", "pixel", "sprite", "sprites",
  "social", "gradient", "placeholder", "facebook", "twitter", "youtube", "instagram", "soundcloud",
  "payment", "visa", "mastercard", "paypal", "amex", "flag", "flags", "lang", "language", "country",
  "arrow", "cart", "close", "menu", "loader", "banner", "thumbnail",
]);
const VIDEO_HOST_RX = /(^|\.)(ytimg\.com|youtube\.com|youtube-nocookie\.com|youtu\.be|vimeocdn\.com|vimeo\.com)$/i;

function isBadImage(imgUrl: string, altText = ""): boolean {
  let u: URL;
  try { u = new URL(imgUrl); } catch { return true; }
  if (!/^https?:$/.test(u.protocol)) return true;
  if (VIDEO_HOST_RX.test(u.hostname)) return true;
  const file = fileNameOf(imgUrl);
  if (/\.svg$/.test(file) || /^og[-_]?default|share[-_]?image|default[-_]?share/.test(file)) return true;
  if (/^flag[-_]/.test(file)) return true;
  return [...wordsOf(file), ...wordsOf(altText)].some((w) => BLOCK_WORDS.has(w));
}

// width/height attributes under 200 x 120 mean an icon, not a product shot.
function isTinyTag(tag: string): boolean {
  const w = Number((tag.match(/\bwidth=["']?(\d+)/i) || [])[1] || 0);
  const h = Number((tag.match(/\bheight=["']?(\d+)/i) || [])[1] || 0);
  return (w > 0 && w < 200) || (h > 0 && h < 120);
}

const UI_WORDS = new Set(["screenshot", "gui", "interface", "ui", "plugin", "window", "fullui", "packshot", "product"]);
const SLUG_STOP = new Set(["products", "product", "shop", "reverb", "software", "instruments", "overview", "html", "php", "libraries", "pages", "free", "download", "www", "com"]);

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { url } = await req.json();
    if (!url || !/^https?:\/\//i.test(url)) return json({ imageUrl: "" }, 400);

    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      redirect: "follow",
    });
    if (!res.ok) return json({ imageUrl: "" });

    const html = await res.text();
    const finalUrl = res.url || url;

    // Product words from the page path (pro-q-4, serum-2, ...); digits-only tokens like "76187" say nothing.
    const slugTokens = new URL(finalUrl).pathname
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .map((t) => t.replace(/\d+$/, ""))
      .filter((t) => t.length >= 3 && !SLUG_STOP.has(t));

    // 1st choice: an <img> on the page that names the product in its file name or alt text.
    let best = "";
    let bestScore = -1;
    for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
      const srcMatch = tag.match(/\b(?:data-src|data-lazy-src|src)=["']([^"']+)["']/i);
      if (!srcMatch || !srcMatch[1] || srcMatch[1].startsWith("data:")) continue;
      const absUrl = resolveAbsoluteUrl(finalUrl, srcMatch[1].trim());
      if (!absUrl) continue;
      const altText = (tag.match(/\balt=["']([^"']*)["']/i) || [])[1] || "";
      if (isBadImage(absUrl, altText) || isTinyTag(tag)) continue;

      const words = [...wordsOf(fileNameOf(absUrl)), ...wordsOf(altText)];
      const joined = words.join(" ");
      let productHits = 0;
      for (const token of slugTokens) if (joined.includes(token)) productHits++;
      if (productHits === 0) continue; // must be about this product
      let score = productHits * 6;
      if (words.some((w) => UI_WORDS.has(w))) score += 10;
      if (/\.(png|webp|jpe?g)(\?|$)/i.test(absUrl)) score += 2;
      if (score > bestScore) {
        bestScore = score;
        best = absUrl;
      }
    }
    if (best) return json({ imageUrl: best });

    // 2nd choice: og:image / twitter:image, unless it is a logo, banner or video thumbnail.
    const metaPatterns = [
      /<meta[^>]+property=["']og:image:secure_url["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image:secure_url["']/i,
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
      /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i,
    ];
    for (const regex of metaPatterns) {
      const match = html.match(regex);
      if (!match || !match[1]) continue;
      const candidate = resolveAbsoluteUrl(finalUrl, match[1].trim());
      if (candidate && !isBadImage(candidate)) return json({ imageUrl: candidate });
    }

    return json({ imageUrl: "" });
  } catch {
    return json({ imageUrl: "" });
  }
});
