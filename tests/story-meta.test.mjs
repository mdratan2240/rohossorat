import test from "node:test";
import assert from "node:assert/strict";
import storyMeta from "../netlify/functions/story-meta.mjs";

const originalFetch = globalThis.fetch;
const originalApiKey = process.env.FIREBASE_API_KEY;

function restore() {
  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) delete process.env.FIREBASE_API_KEY;
  else process.env.FIREBASE_API_KEY = originalApiKey;
}

test("rejects malformed story IDs without requesting external data", async () => {
  process.env.FIREBASE_API_KEY = "test-key";
  let called = false;
  globalThis.fetch = async () => { called = true; throw new Error("should not fetch"); };
  try {
    const response = await storyMeta(new Request("https://example.test/.netlify/functions/story-meta?id=bad%2Fid"));
    assert.equal(response.status, 404);
    assert.equal(called, false);
  } finally { restore(); }
});

test("returns 503 when the Firebase API key is missing", async () => {
  delete process.env.FIREBASE_API_KEY;
  try {
    const response = await storyMeta(new Request("https://example.test/.netlify/functions/story-meta?id=story123"));
    assert.equal(response.status, 503);
  } finally { restore(); }
});

test("returns story-specific SEO tags and Article JSON-LD for a published story", async () => {
  process.env.FIREBASE_API_KEY = "test-key";
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/index.html")) {
      return new Response('<html><head><title>Home</title><meta name="description" content="Home"><meta property="og:title" content="Home"><meta property="og:description" content="Home"><meta property="og:url" content="https://example.test/"><meta property="og:type" content="website"><meta name="twitter:title" content="Home"><meta name="twitter:description" content="Home"><link rel="canonical" href="https://example.test/"></head><body></body></html>');
    }
    return new Response(JSON.stringify({
      name: "projects/rohossorat/databases/(default)/documents/stories/story123",
      createTime: "2026-01-01T00:00:00Z",
      updateTime: "2026-01-02T00:00:00Z",
      fields: {
        published: { booleanValue: true },
        title: { stringValue: "পরীক্ষার গল্প" },
        summary: { stringValue: "একটি পরীক্ষামূলক বিবরণ" },
        imageUrl: { stringValue: "https://cdn.example.test/cover.jpg" }
      }
    }), { headers: { "content-type": "application/json" } });
  };
  try {
    const response = await storyMeta(new Request("https://example.test/.netlify/functions/story-meta?id=story123"));
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /পরীক্ষার গল্প \| রহস্যরাত/);
    assert.match(html, /og:image/);
    assert.match(html, /https:\/\/cdn\.example\.test\/cover\.jpg/);
    assert.match(html, /application\/ld\+json/);
    assert.match(html, /"@type":"Article"/);
    assert.match(html, /story123/);
  } finally { restore(); }
});

test("reports Firestore permission failures instead of falsely saying story is missing", async () => {
  process.env.FIREBASE_API_KEY = "test-key";
  globalThis.fetch = async (url) => String(url).endsWith("/index.html")
    ? new Response("<html><head></head><body></body></html>")
    : new Response("permission denied", { status: 403 });
  try {
    const response = await storyMeta(new Request("https://example.test/.netlify/functions/story-meta?id=story123"));
    assert.equal(response.status, 502);
    assert.match(await response.text(), /Unable to verify story access/);
  } finally { restore(); }
});

test("does not expose unpublished stories", async () => {
  process.env.FIREBASE_API_KEY = "test-key";
  globalThis.fetch = async (url) => String(url).endsWith("/index.html")
    ? new Response("<html><head></head><body></body></html>")
    : new Response(JSON.stringify({ fields: { published: { booleanValue: false } } }), {
        headers: { "content-type": "application/json" }
      });
  try {
    const response = await storyMeta(new Request("https://example.test/.netlify/functions/story-meta?id=draft123"));
    assert.equal(response.status, 404);
  } finally { restore(); }
});
