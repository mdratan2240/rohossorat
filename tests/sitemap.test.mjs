import test from "node:test";
import assert from "node:assert/strict";
import sitemap from "../netlify/functions/sitemap.mjs";

const originalFetch = globalThis.fetch;
const originalApiKey = process.env.FIREBASE_API_KEY;

function restore() {
  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) delete process.env.FIREBASE_API_KEY;
  else process.env.FIREBASE_API_KEY = originalApiKey;
}

test("returns 503 when the Firebase API key is missing", async () => {
  delete process.env.FIREBASE_API_KEY;
  try {
    const response = await sitemap();
    assert.equal(response.status, 503);
  } finally { restore(); }
});

test("creates sitemap entries only from published Firestore query results", async () => {
  process.env.FIREBASE_API_KEY = "test-key";
  let requestBody;
  globalThis.fetch = async (url, options) => {
    assert.match(String(url), /documents:runQuery/);
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify([
      { document: { name: "projects/rohossorat/databases/(default)/documents/stories/storyA", updateTime: "2026-01-01T00:00:00Z" } },
      { document: { name: "projects/rohossorat/databases/(default)/documents/stories/storyB" } },
      { document: { name: "projects/rohossorat/databases/(default)/documents/stories/bad%2Fid" } },
      {}
    ]), { headers: { "content-type": "application/json" } });
  };
  try {
    const response = await sitemap();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "application/xml; charset=utf-8");
    const xml = await response.text();
    assert.match(xml, /<loc>https:\/\/imaginative-squirrel-3fbfd1\.netlify\.app\/story\/storyA<\/loc>/);
    assert.match(xml, /<loc>https:\/\/imaginative-squirrel-3fbfd1\.netlify\.app\/story\/storyB<\/loc>/);
    assert.doesNotMatch(xml, /bad%2Fid/);
    assert.equal((xml.match(/<url>/g) || []).length, 3);
    assert.equal(requestBody.structuredQuery.where.fieldFilter.field.fieldPath, "published");
    assert.equal(requestBody.structuredQuery.where.fieldFilter.value.booleanValue, true);
  } finally { restore(); }
});

test("returns an error response when Firestore cannot be queried", async () => {
  process.env.FIREBASE_API_KEY = "test-key";
  globalThis.fetch = async () => new Response("denied", { status: 403 });
  try {
    const response = await sitemap();
    assert.equal(response.status, 502);
  } finally { restore(); }
});
