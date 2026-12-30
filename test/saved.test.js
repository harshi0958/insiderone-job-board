import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.js";

async function withServer(run) {
  const directory = await mkdtemp(join(tmpdir(), "job-board-test-"));
  const savedPath = join(directory, "saved.json");
  const server = createApp({ savedPath });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await run({ baseUrl, savedPath });
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await rm(directory, { recursive: true, force: true });
  }
}

async function jsonRequest(baseUrl, path, options) {
  const response = await fetch(`${baseUrl}${path}`, options);
  return { response, body: await response.json() };
}

test("GET /api/saved starts with an empty list", async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, body } = await jsonRequest(baseUrl, "/api/saved");
    assert.equal(response.status, 200);
    assert.deepEqual(body, []);
  });
});

test("POST /api/saved saves a known job and GET returns the full job", async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, body } = await jsonRequest(baseUrl, "/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId: "j2" }),
    });
    assert.equal(response.status, 200);
    assert.equal(body.job.id, "j2");
    assert.equal(body.saved, true);

    const saved = await jsonRequest(baseUrl, "/api/saved");
    assert.equal(saved.response.status, 200);
    assert.deepEqual(saved.body.map((job) => job.id), ["j2"]);
  });
});

test("saving the same job twice keeps one copy", async () => {
  await withServer(async ({ baseUrl }) => {
    const options = {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId: "j1" }),
    };
    await jsonRequest(baseUrl, "/api/saved", options);
    await jsonRequest(baseUrl, "/api/saved", options);

    const { body } = await jsonRequest(baseUrl, "/api/saved");
    assert.deepEqual(body.map((job) => job.id), ["j1"]);
  });
});

test("POST returns a clear 404 for an unknown job id", async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, body } = await jsonRequest(baseUrl, "/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId: "missing-job" }),
    });
    assert.equal(response.status, 404);
    assert.match(body.error, /missing-job/);
  });
});

test("POST rejects a missing jobId and malformed JSON without crashing", async () => {
  await withServer(async ({ baseUrl }) => {
    const missing = await jsonRequest(baseUrl, "/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(missing.response.status, 400);
    assert.match(missing.body.error, /jobId is required/);

    const malformed = await jsonRequest(baseUrl, "/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not-json",
    });
    assert.equal(malformed.response.status, 400);
    assert.match(malformed.body.error, /valid JSON/);
  });
});

test("DELETE removes a saved job", async () => {
  await withServer(async ({ baseUrl }) => {
    await jsonRequest(baseUrl, "/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId: "j3" }),
    });

    const removed = await jsonRequest(baseUrl, "/api/saved/j3", { method: "DELETE" });
    assert.equal(removed.response.status, 200);
    assert.deepEqual(removed.body, { jobId: "j3", saved: false });

    const saved = await jsonRequest(baseUrl, "/api/saved");
    assert.deepEqual(saved.body, []);
  });
});

test("DELETE returns a clear 404 for an unknown job id", async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, body } = await jsonRequest(baseUrl, "/api/saved/not-a-job", { method: "DELETE" });
    assert.equal(response.status, 404);
    assert.match(body.error, /not-a-job/);
  });
});

test("saved jobs persist in the JSON file", async () => {
  await withServer(async ({ baseUrl, savedPath }) => {
    await jsonRequest(baseUrl, "/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId: "j8" }),
    });

    const storedIds = JSON.parse(await readFile(savedPath, "utf8"));
    assert.deepEqual(storedIds, ["j8"]);
  });
});
