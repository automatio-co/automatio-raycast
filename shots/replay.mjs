// Gives the extension answers that the real API gave before (shots/answers.json), so that
// pictures can be taken on a machine that holds no API key.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const answers = JSON.parse(readFileSync(new URL("./answers.json", import.meta.url), "utf8"));
let looks = 0;
createServer((request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  let answer;
  if (pathname === "/api/v1/tools/web_search") answer = answers.search;
  else if (pathname === "/api/v1/tools/web_read_url") answer = answers.page;
  else if (pathname === "/api/v1/agent/jobs") answer = { jobs: answers.jobs, nextCursor: null };
  else if (pathname === "/api/v1/agent") answer = { jobId: answers.task.jobId, status: "running" };
  else if (pathname.startsWith("/api/v1/agent/"))
    answer = answers.tasks[decodeURIComponent(pathname.split("/").at(-1))] ?? answers.task;
  console.log(request.method, pathname, answer ? "answered" : "unknown", ++looks);
  response.writeHead(answer ? 200 : 404, { "content-type": "application/json" });
  response.end(JSON.stringify(answer ?? { error: "Not found." }));
}).listen(8787, "127.0.0.1");
