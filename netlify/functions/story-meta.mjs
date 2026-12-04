// Serve the normal story app shell with story-specific SEO metadata for crawlers and social previews.
const SITE_URL = "https://imaginative-squirrel-3fbfd1.netlify.app";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

function setTag(html, pattern, tag) {
  return pattern.test(html) ? html.replace(pattern, tag) : html.replace("</head>", tag + "\n</head>");
}

export default async (request) => {
  const requestUrl = new URL(request.url);
  const id = requestUrl.searchParams.get("id") || "";
  if (!/^[A-Za-z0-9_-]{1,150}$/.test(id)) {
    return new Response("Story not found.", { status: 404 });
  }

  const apiKey = process.env.FIREBASE_API_KEY;
  if (!apiKey) {
    return new Response("FIREBASE_API_KEY is not configured.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" }
    });
  }

  try {
    const [shellResponse, storyResponse] = await Promise.all([
      fetch(SITE_URL + "/index.html"),
      fetch("https://firestore.googleapis.com/v1/projects/rohossorat/databases/(default)/documents/stories/" +
        encodeURIComponent(id) + "?key=" + encodeURIComponent(apiKey))
    ]);

    if (!shellResponse.ok) throw new Error("Unable to load website shell.");
    if (!storyResponse.ok) {
      return new Response(
        storyResponse.status === 404 ? "Story not found." : "Unable to verify story access from Firestore.",
        {
          status: storyResponse.status === 404 ? 404 : 502,
          headers: { "content-type": "text/plain; charset=utf-8" }
        }
      );
    }

    const document = await storyResponse.json();
    const fields = document.fields || {};
    if (fields.published?.booleanValue !== true) {
      return new Response("Story not found.", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8" }
      });
    }

    const title = fields.title?.stringValue || "বাংলা রহস্যের গল্প";
    const description = (fields.summary?.stringValue ||
      "রহস্যরাতে পড়ুন বাংলা ভূত, জিন ও রহস্যের গল্প।").replace(/\s+/g, " ").slice(0, 155);
    const canonical = SITE_URL + "/story/" + encodeURIComponent(id);
    const image = fields.imageUrl?.stringValue || "";
    let html = await shellResponse.text();

    html = html.replace(/<title>[\s\S]*?<\/title>/i, "<title>" + escapeHtml(title) + " | রহস্যরাত</title>");
    html = setTag(html, /<meta name="description" content="[^"]*">/i,
      '<meta name="description" content="' + escapeHtml(description) + '">');
    html = setTag(html, /<meta property="og:title" content="[^"]*">/i,
      '<meta property="og:title" content="' + escapeHtml(title + " | রহস্যরাত") + '">');
    html = setTag(html, /<meta property="og:description" content="[^"]*">/i,
      '<meta property="og:description" content="' + escapeHtml(description) + '">');
    html = setTag(html, /<meta property="og:url" content="[^"]*">/i,
      '<meta property="og:url" content="' + escapeHtml(canonical) + '">');
    html = setTag(html, /<meta property="og:type" content="[^"]*">/i,
      '<meta property="og:type" content="article">');
    html = setTag(html, /<meta name="twitter:title" content="[^"]*">/i,
      '<meta name="twitter:title" content="' + escapeHtml(title + " | রহস্যরাত") + '">');
    html = setTag(html, /<meta name="twitter:description" content="[^"]*">/i,
      '<meta name="twitter:description" content="' + escapeHtml(description) + '">');
    html = setTag(html, /<link rel="canonical" href="[^"]*">/i,
      '<link rel="canonical" href="' + escapeHtml(canonical) + '">');

    if (image && /^https:\/\//i.test(image)) {
      html = setTag(html, /<meta property="og:image" content="[^"]*">/i,
        '<meta property="og:image" content="' + escapeHtml(image) + '">');
      html = setTag(html, /<meta name="twitter:image" content="[^"]*">/i,
        '<meta name="twitter:image" content="' + escapeHtml(image) + '">');
    }

    const articleData = {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: title,
      description,
      inLanguage: "bn-BD",
      mainEntityOfPage: canonical,
      image: image && /^https:\/\//i.test(image) ? [image] : undefined,
      datePublished: document.createTime,
      dateModified: document.updateTime,
      publisher: { "@type": "Organization", name: "রহস্যরাত", url: SITE_URL }
    };
    const jsonLd = JSON.stringify(articleData).replace(/</g, "\\u003c");
    html = html.replace("</head>", '<script id="story-jsonld" type="application/ld+json">' + jsonLd + "</script>\n</head>");

    return new Response(html, {
      status: 200,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=300"
      }
    });
  } catch {
    return new Response("Unable to prepare story page.", {
      status: 502,
      headers: { "content-type": "text/plain; charset=utf-8" }
    });
  }
};
