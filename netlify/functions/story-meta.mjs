// Server-render story-specific metadata for search engines and social previews.
const SITE_URL = "https://imaginative-squirrel-3fbfd1.netlify.app";
const API_KEY = process.env.FIREBASE_API_KEY || "AIzaSyC_lZefztbEF4W9LDrci9YeFqslHPRyqFw";

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}
function field(fields, name) {
  const value = fields?.[name];
  if (!value) return "";
  if (typeof value.stringValue === "string") return value.stringValue;
  if (typeof value.booleanValue === "boolean") return value.booleanValue;
  return "";
}
function setMeta(html, key, value, attribute = "property") {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp("<meta\\b(?=[^>]*\\b" + attribute + "=[\\\"]" + escapedKey + "[\\\"])[^>]*>", "i");
  const tag = '<meta ' + attribute + '="' + esc(key) + '" content="' + esc(value) + '">';
  return re.test(html) ? html.replace(re, tag) : html.replace("</head>", "  " + tag + "\\n</head>");
}
function setCanonical(html, url) {
  const tag = '<link rel="canonical" href="' + esc(url) + '">';
  const re = /<link\\b(?=[^>]*\\brel=["']canonical["'])[^>]*>/i;
  return re.test(html) ? html.replace(re, tag) : html.replace("</head>", "  " + tag + "\\n</head>");
}

export default async (request) => {
  const url = new URL(request.url);
  const id = (url.searchParams.get("id") || url.pathname.split("/").filter(Boolean).pop() || "").trim();
  if (!/^[A-Za-z0-9_-]{1,150}$/.test(id)) {
    return new Response("Invalid story id.", { status: 400 });
  }

  try {
    const [pageResponse, storyResponse] = await Promise.all([
      fetch(new URL("/index.html", url.origin)),
      fetch("https://firestore.googleapis.com/v1/projects/rohossorat/databases/(default)/documents/stories/" +
        encodeURIComponent(id) + "?key=" + encodeURIComponent(API_KEY))
    ]);
    if (!pageResponse.ok) throw new Error("Could not load the site page.");
    let html = await pageResponse.text();
    if (!storyResponse.ok) {
      return new Response(html, {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" }
      });
    }

    const document = await storyResponse.json();
    const fields = document.fields || {};
    if (field(fields, "published") !== true) {
      return new Response("Story not found.", { status: 404 });
    }
    const titleText = String(field(fields, "title") || "বাংলা রহস্যের গল্প").trim();
    const summaryText = String(field(fields, "summary") || ("রহস্যরাতে পড়ুন " + titleText + "—বাংলা ভূত, জিন ও রহস্যের গল্প।"))
      .replace(/\\s+/g, " ").slice(0, 200);
    const image = String(field(fields, "imageUrl") || field(fields, "coverImageUrl") || "");
    const imageUrl = /^https:\\/\\//i.test(image) ? image : "";
    const canonical = SITE_URL + "/story/" + encodeURIComponent(id);
    const title = titleText + " | রহস্যরাত";

    html = html.replace(/<title>[^<]*<\\/title>/i, "<title>" + esc(title) + "</title>");
    html = setMeta(html, "description", summaryText, "name");
    html = setMeta(html, "og:title", title);
    html = setMeta(html, "og:description", summaryText);
    html = setMeta(html, "og:type", "article");
    html = setMeta(html, "og:url", canonical);
    html = setMeta(html, "og:site_name", "রহস্যরাত");
    html = setMeta(html, "twitter:card", imageUrl ? "summary_large_image" : "summary", "name");
    html = setMeta(html, "twitter:title", title, "name");
    html = setMeta(html, "twitter:description", summaryText, "name");
    html = setCanonical(html, canonical);

    if (imageUrl) {
      html = setMeta(html, "og:image", imageUrl);
      html = setMeta(html, "twitter:image", imageUrl, "name");
      html = setMeta(html, "og:image:alt", title);
    } else {
      html = html.replace(/<meta\\b(?=[^>]*\\bproperty=["']og:image["'])[^>]*>/ig, "");
      html = html.replace(/<meta\\b(?=[^>]*\\bname=["']twitter:image["'])[^>]*>/ig, "");
    }

    const article = {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: titleText,
      description: summaryText,
      inLanguage: "bn-BD",
      mainEntityOfPage: canonical,
      publisher: { "@type": "Organization", name: "রহস্যরাত", url: SITE_URL },
      ...(imageUrl ? { image: [imageUrl] } : {})
    };
    const jsonLd = JSON.stringify(article).replace(/</g, "\\u003c");
    const script = '<script type="application/ld+json" id="story-jsonld">' + jsonLd + "</script>";
    if (/<script\\b[^>]*id=["']story-jsonld["'][^>]*>[\\s\\S]*?<\\/script>/i.test(html)) {
      html = html.replace(/<script\\b[^>]*id=["']story-jsonld["'][^>]*>[\\s\\S]*?<\\/script>/i, script);
    } else {
      html = html.replace("</head>", "  " + script + "\\n</head>");
    }

    return new Response(html, {
      status: 200,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
        "x-robots-tag": "index, follow, max-image-preview:large"
      }
    });
  } catch (error) {
    return new Response("Story page temporarily unavailable.", {
      status: 502,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
    });
  }
};
