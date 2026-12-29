import { createServer } from "node:http";

/**
 * A local stand-in for the Automatio API. `script` holds answers to give first, in order:
 * { status, body } answers, { drop: true } closes the connection, after the work when `did` is set.
 */
export async function startFake() {
  const state = { calls: [], script: [], tasks: new Map(), looksUntilDone: 2 };
  const server = createServer((request, response) => {
    let text = "";
    request.on("data", (chunk) => (text += chunk));
    request.on("end", () => {
      const url = new URL(request.url, "http://fake");
      const body = text ? JSON.parse(text) : undefined;
      state.calls.push({ method: request.method, path: url.pathname, query: url.searchParams, body, key: request.headers.authorization });
      const answer = (status, value) => {
        response.writeHead(status, { "content-type": "application/json" });
        response.end(typeof value === "string" ? value : JSON.stringify(value));
      };
      const start = () => {
        const known = [...state.tasks.values()].find((task) => task.key === body.idempotencyKey);
        if (known) return known;
        const task = { key: body.idempotencyKey, jobId: `job-${state.tasks.size + 1}`, looks: 0, goal: body.goal };
        state.tasks.set(task.jobId, task);
        return task;
      };
      const step = state.script.shift();
      if (step?.drop) {
        if (step.did) start();
        return request.socket.destroy();
      }
      if (step) return answer(step.status, step.body ?? {});
      if (request.headers.authorization !== "Bearer aut_FAKE") {
        return answer(401, { error: "API key not found or revoked.", remedy: { action: "Make a new key.", url: "https://automatio.ai/integrations?tab=api-keys" } });
      }
      if (url.pathname === "/api/v1/agent") return answer(202, { jobId: start().jobId, status: "running" });
      if (url.pathname === "/api/v1/agent/jobs") {
        const second = url.searchParams.get("cursor") === "next";
        const jobs = second
          ? [{ jobId: "job-old", title: "Old task", status: "failed", createdAt: "2026-12-01T10:00:00.000Z" }]
          : [{ jobId: "job-new", title: "New task", status: "completed", createdAt: "2026-12-02T10:00:00.000Z" }];
        return answer(200, { jobs, nextCursor: second ? null : "next" });
      }
      if (url.pathname.startsWith("/api/v1/agent/")) {
        const jobId = decodeURIComponent(url.pathname.split("/").at(-1));
        const task = state.tasks.get(jobId);
        if (!task) return answer(404, { error: "No such task." });
        const done = ++task.looks >= state.looksUntilDone;
        return answer(200, { jobId, status: done ? "completed" : "running", result: done ? `Done: ${task.goal}` : null, creditsSpent: task.looks });
      }
      if (url.pathname === "/api/v1/tools/web_search") {
        return answer(200, { success: true, data: { results: [{ title: "Example", url: "https://www.example.com/a", description: "A page" }, { title: "Bad", url: "javascript:alert(1)" }] } });
      }
      if (url.pathname === "/api/v1/tools/web_read_url") {
        return answer(200, { success: true, data: { url: body.url, title: "Example", content: "# Example\n\nText." } });
      }
      return answer(404, { error: "Not found." });
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  /** `fetch`, with every call for automatio.ai going to this server instead. */
  const realFetch = globalThis.fetch;
  const fetchFake = (url, init) => realFetch(String(url).replace("https://automatio.ai", origin), init);
  return { state, fetch: fetchFake, close: () => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); } };
}
