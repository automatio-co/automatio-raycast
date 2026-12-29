import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createClient, toWebAddress } from "../automatio/src/lib/client.ts";
import { startFake } from "./fake-automatio.mjs";

let fake;
let client;
let slept;
beforeEach(async () => {
  fake = await startFake();
  slept = [];
  client = createClient({ apiKey: " aut_FAKE\n", fetch: fake.fetch, sleep: async (ms) => { slept.push(ms); } });
});
afterEach(() => fake.close());

const follow = async (jobId, signal = new AbortController().signal) => {
  const seen = { tasks: [], problems: [] };
  await client.followTask(jobId, { signal, onTask: (t) => seen.tasks.push(t), onProblem: (p) => seen.problems.push(p) });
  return seen;
};

test("starts a task, looks until it ends, returns its answer", async () => {
  const { jobId } = await client.startTask({ goal: "Say hi", requestId: "r1" });
  const { tasks } = await follow(jobId);
  assert.deepEqual(tasks.map((t) => t.status), ["running", "completed"]);
  assert.equal(tasks.at(-1).result, "Done: Say hi");
  assert.deepEqual(fake.state.calls[0].body, { goal: "Say hi", idempotencyKey: "r1" });
  assert.equal(fake.state.calls[0].key, "Bearer aut_FAKE");
});

test("a connection lost after the start gives the first task, not a second one", async () => {
  fake.state.script.push({ drop: true, did: true });
  const { jobId } = await client.startTask({ goal: "Say hi", requestId: "r1" });
  assert.equal(jobId, "job-1");
  assert.equal(fake.state.tasks.size, 1);
  assert.equal(fake.state.calls.length, 2);
});

test("401, 402 and 403 are said in the API's words, with the fix, and are not repeated", async () => {
  for (const status of [401, 402, 403]) {
    fake.state.calls.length = 0;
    fake.state.script.push({ status, body: { error: "Refused", remedy: { action: "Do this.", url: "https://automatio.ai/credits" } } });
    await assert.rejects(client.startTask({ goal: "x", requestId: "r" }), { message: "Refused. Do this.", status, fixUrl: "https://automatio.ai/credits" });
    assert.equal(fake.state.calls.length, 1);
  }
});

test("a fix address on another site is not offered", async () => {
  fake.state.script.push({ status: 402, body: { error: "No", remedy: { url: "https://automatio.ai.example.com/" } } });
  await assert.rejects(client.readPage("https://example.com"), { fixUrl: undefined });
});

test("a start answered 429 or 503 is tried again with the same id, and gives up after four", async () => {
  fake.state.script.push({ status: 429 }, { status: 503 });
  await client.startTask({ goal: "x", requestId: "same" });
  assert.deepEqual(fake.state.calls.map((c) => c.body.idempotencyKey), ["same", "same", "same"]);
  fake.state.calls.length = 0;
  fake.state.script.push(...Array(4).fill({ status: 503 }));
  await assert.rejects(client.startTask({ goal: "y", requestId: "other" }), { status: 503 });
  assert.equal(fake.state.calls.length, 4);
});

test("a slow task is followed through lost connections, with longer and longer pauses", async () => {
  fake.state.looksUntilDone = 5;
  const { jobId } = await client.startTask({ goal: "slow", requestId: "r" });
  fake.state.script.push({ drop: true }, { status: 429 }, { status: 502, body: "<html>" });
  const { tasks, problems } = await follow(jobId);
  assert.equal(tasks.at(-1).status, "completed");
  assert.equal(problems.length, 3);
  assert.deepEqual(slept.slice(0, 4), [8000, 16000, 30000, 4000]);
});

test("looking stops at once when the view closes, and on a refusal", async () => {
  fake.state.looksUntilDone = Infinity;
  const { jobId } = await client.startTask({ goal: "endless", requestId: "r" });
  const real = createClient({ apiKey: "aut_FAKE", fetch: fake.fetch });
  const controller = new AbortController();
  const began = Date.now();
  await real.followTask(jobId, { signal: controller.signal, onTask: () => controller.abort() });
  assert.ok(Date.now() - began < 1000);
  await assert.rejects(follow("nothing"), { status: 404 });
});

test("search keeps web addresses only; a page and a list are read", async () => {
  assert.deepEqual((await client.searchWeb({ query: "q" })).map((r) => r.url), ["https://www.example.com/a"]);
  assert.equal((await client.readPage("https://example.com")).content, "# Example\n\nText.");
  const list = await client.listTasks({ limit: 5, cursor: "next" });
  assert.equal(list.jobs[0].jobId, "job-old");
});

test("what counts as a web address", () => {
  assert.equal(toWebAddress(" example.com/a "), "https://example.com/a");
  assert.equal(toWebAddress("http://example.com"), "http://example.com/");
  for (const bad of ["", undefined, "two words", "javascript:alert(1)", "file:///etc/passwd", "localhost", "word"]) {
    assert.equal(toWebAddress(bad), undefined, String(bad));
  }
});
