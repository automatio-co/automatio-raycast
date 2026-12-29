import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, afterEach, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { startFake } from "./fake-automatio.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const extension = join(here, "../automatio");
const fromExtension = createRequire(join(extension, "package.json"));
const folder = mkdtempSync(join(tmpdir(), "raycast-views-"));
const host = (globalThis.raycastHost = {});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let app;
let fake;
let screen;
const realFetch = globalThis.fetch;

before(() => {
  fromExtension("esbuild").buildSync({
    stdin: {
      contents: ["run-task", "my-tasks", "search-web", "read-web-page"]
        .map((name) => `export { default as ${name.replaceAll("-", "_")} } from "./src/${name}";`)
        .concat(["run-task", "get-task", "list-tasks", "read-web-page"].map((name) => `export * as tool_${name.replaceAll("-", "_")} from "./src/tools/${name}";`))
        .concat(`export * as React from "react"; export { create, act } from "react-test-renderer";`)
        .join("\n"),
      resolveDir: extension,
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "cjs",
    outfile: join(folder, "app.cjs"),
    jsx: "automatic",
    nodePaths: [join(here, "../node_modules")],
    alias: { "@raycast/api": join(here, "raycast-stub.jsx"), react: join(extension, "node_modules/react") },
    logLevel: "error",
  });
  app = createRequire(import.meta.url)(join(folder, "app.cjs"));
});
after(() => rmSync(folder, { recursive: true }));

beforeEach(async () => {
  fake = await startFake();
  globalThis.fetch = (url, init) =>
    String(url).startsWith("https://automatio.ai") ? fake.fetch(url, init) : realFetch(url, init);
  // The fake's own fetch must reach the network, not this wrapper.
  Object.assign(host, { apiKey: "aut_FAKE", toasts: [], pushed: [], clipboard: undefined, preferencesOpened: false });
});
afterEach(async () => {
  await app.act(async () => screen?.unmount());
  screen = undefined;
  globalThis.fetch = realFetch;
  await fake.close();
});

const show = (element) => app.act(async () => { screen = app.create(element); });
const h = (type, props = {}) => app.React.createElement(type, { arguments: {}, ...props });
const all = (name) => screen.root.findAll((node) => node.type === name);
const action = (title) => screen.root.find((node) => typeof node.type === "string" && node.type.startsWith("Action") && node.props.title === title);
const until = async (check) => {
  for (let i = 0; i < 400; i++) {
    let ok = false;
    await app.act(async () => { ok = await check(); await new Promise((r) => setTimeout(r, 25)); });
    if (ok) return;
  }
  assert.fail(`not reached: ${check}`);
};
const starts = () => fake.state.calls.filter((c) => c.path === "/api/v1/agent");

test("Run Task: send a goal, see it work, see the result and its actions", async () => {
  await show(h(app.run_task, { fallbackText: "Say hi" }));
  assert.equal(all("Form.TextArea")[0].props.value, "Say hi");
  assert.equal(all("Form")[0].props.navigationTitle, undefined);
  await app.act(() => action("Run Task").props.onSubmit({ goal: "Say hi" }));
  assert.equal(starts().length, 1);
  assert.equal(host.pushed.length, 1);
  assert.equal(all("Form.TextArea")[0].props.value, "");
  const view = host.pushed[0];
  await app.act(async () => screen.unmount());
  await show(view);
  await until(() => /agent is working/.test(all("Detail")[0].props.markdown));
  assert.equal(all("Detail")[0].props.isLoading, true);
  await until(() => all("Detail")[0].props.markdown === "Done: Say hi");
  assert.equal(all("Detail")[0].props.isLoading, false);
  assert.equal(action("Copy Result").props.content, "Done: Say hi");
  assert.equal(action("Open in Automatio").props.url, "https://automatio.ai/chat/job-1");
  assert.equal(action("Continue Task").props.hasTarget, true);
});

test("Run Task: Return pressed twice starts one task", async () => {
  await show(h(app.run_task));
  const press = action("Run Task").props.onSubmit;
  await app.act(() => Promise.all([press({ goal: "Once" }), press({ goal: "Once" })]));
  assert.equal(starts().length, 1);
});

test("Run Task: after a refusal the form stays filled and the next try is a new request", async () => {
  fake.state.script.push({ status: 402, body: { error: "Out of credits", remedy: { action: "Buy credits." } } });
  await show(h(app.run_task, { draftValues: { goal: "Costly" } }));
  await app.act(() => action("Run Task").props.onSubmit({ goal: "Costly" }));
  assert.equal(host.pushed.length, 0);
  assert.equal(all("Form.TextArea")[0].props.value, "Costly");
  const failure = host.toasts.at(-1);
  assert.equal(failure.title, "Could not start the task");
  assert.match(failure.message, /Out of credits\. Buy credits\./);
  await app.act(() => action("Run Task").props.onSubmit({ goal: "Costly" }));
  const [first, second] = starts().map((c) => c.body.idempotencyKey);
  assert.notEqual(first, second);
});

test("Run Task: after a start with no answer, Return again gives the task that did start", async () => {
  fake.state.script.push({ drop: true, did: true }, ...Array(3).fill({ drop: true }));
  await show(h(app.run_task));
  await app.act(() => action("Run Task").props.onSubmit({ goal: "Once" }));
  assert.equal(host.pushed.length, 0);
  assert.match(host.toasts.at(-1).message, /Could not reach Automatio/);
  await app.act(() => action("Run Task").props.onSubmit({ goal: "Once" }));
  assert.equal(host.pushed[0].props.jobId, "job-1");
  assert.equal(fake.state.tasks.size, 1);
});

test("My Tasks: lists, loads the next page, opens a task", async () => {
  await show(h(app.my_tasks));
  await until(() => all("List.Item").length === 1);
  assert.equal(all("List.Item")[0].props.title, "New task");
  assert.equal(all("List")[0].props.pagination.hasMore, true);
  await app.act(async () => all("List")[0].props.pagination.onLoadMore());
  await until(() => all("List.Item").length === 2);
  assert.equal(all("List")[0].props.pagination.hasMore, false);
  assert.equal(screen.root.findAll((n) => n.type === "Action.Push" && n.props.title === "Show Task").length, 2);
});

test("My Tasks: a wrong key says so and offers the preferences first", async () => {
  host.apiKey = "aut_WRONG_FAKE";
  await show(h(app.my_tasks));
  await until(() => all("List.EmptyView")[0]?.props.title === "Could Not Load Your Tasks");
  assert.match(all("List.EmptyView")[0].props.description, /API key not found or revoked\. Make a new key\./);
  await app.act(async () => action("Open Extension Preferences").props.onAction());
  assert.equal(host.preferencesOpened, true);
  host.apiKey = "aut_FAKE";
  await app.act(async () => action("Try Again").props.onAction());
  await until(() => all("List.Item").length === 1);
});

test("Search Web: shows web results only, and searches once", async () => {
  await show(h(app.search_web, { arguments: { query: "example" } }));
  await until(() => all("List.Item").length === 1);
  assert.equal(action("Copy Link").props.content, "https://www.example.com/a");
  assert.equal(fake.state.calls.length, 1);
});

test("Read Web Page: reads the address, or offers the copied link without reading it", async () => {
  await show(h(app.read_web_page, { arguments: { url: "example.com/a" } }));
  await until(() => all("Detail")[0].props.markdown === "# Example\n\nText.");
  assert.deepEqual(fake.state.calls[0].body, { url: "https://example.com/a" });
  await app.act(async () => screen.unmount());
  fake.state.calls.length = 0;
  host.clipboard = "https://example.com/copied";
  await show(h(app.read_web_page));
  await until(() => all("Form.TextField")[0].props.value === "https://example.com/copied");
  assert.equal(fake.state.calls.length, 0);
  await app.act(() => action("Read Page").props.onSubmit({ url: "https://example.com/copied" }));
  assert.equal(host.pushed.length, 1);
});

test("AI tools: a task asks first, and answers with its result or its id", async () => {
  const asked = await app.tool_run_task.confirmation({ goal: "Do it" });
  assert.equal(asked.info[0].value, "Do it");
  const done = await app.tool_run_task.default({ goal: "Do it" });
  assert.deepEqual(done, { taskId: "job-1", status: "completed", result: "Done: Do it", creditsSpent: 2 });
  // Started, then every look is refused: the id still comes back.
  fake.state.script.push({ status: 202, body: { jobId: "job-x", status: "running" } }, { status: 401, body: { error: "No" } });
  assert.equal((await app.tool_run_task.default({ goal: "Do it" })).taskId, "job-x");
  assert.equal((await app.tool_get_task.default({ taskId: "job-1" })).result, "Done: Do it");
  assert.equal((await app.tool_list_tasks.default({ limit: 900 })).tasks[0].taskId, "job-new");
  assert.equal(fake.state.calls.at(-1).query.get("limit"), "50");
  await assert.rejects(app.tool_read_web_page.default({ url: "file:///etc/passwd" }), /not a web address/);
});
