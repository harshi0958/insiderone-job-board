// A small job board: a JSON API and one page. Run with `npm start`.
import { createServer } from "node:http";
import { readFile, writeFile, rename } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadJobs, searchJobs, findJob } from "./lib/jobs.js";

const PORT = Number(process.env.PORT ?? 3000);
const DEFAULT_SAVED_PATH = fileURLToPath(new URL("./saved.json", import.meta.url));

function sendJson(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) {
      const error = new Error("Request body is too large");
      error.status = 413;
      throw error;
    }
  }

  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error("Request body must be valid JSON");
    error.status = 400;
    throw error;
  }
}

async function readSavedIds(savedPath) {
  try {
    const raw = await readFile(savedPath, "utf8");
    const ids = JSON.parse(raw);
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) {
      throw new Error("Saved jobs file must contain an array of job IDs");
    }
    return [...new Set(ids)];
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

async function writeSavedIds(savedPath, ids) {
  const temporaryPath = `${savedPath}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(ids, null, 2)}\n`, "utf8");
  await rename(temporaryPath, savedPath);
}

export function createApp({ jobsPath, savedPath = DEFAULT_SAVED_PATH } = {}) {
  // Serialize writes so two quick save/remove requests cannot overwrite each other.
  let writeQueue = Promise.resolve();
  const queueWrite = (operation) => {
    const result = writeQueue.then(operation);
    writeQueue = result.catch(() => {});
    return result;
  };

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");

      if (req.method === "GET" && url.pathname === "/api/jobs") {
        const jobs = await loadJobs(jobsPath);
        return sendJson(res, 200, searchJobs(jobs, url.searchParams.get("q")));
      }

      if (req.method === "GET" && url.pathname === "/api/saved") {
        const [jobs, savedIds] = await Promise.all([loadJobs(jobsPath), readSavedIds(savedPath)]);
        const savedJobs = savedIds.map((id) => findJob(jobs, id)).filter(Boolean);
        return sendJson(res, 200, savedJobs);
      }

      if (req.method === "POST" && url.pathname === "/api/saved") {
        const body = await readJsonBody(req);
        if (!body || typeof body.jobId !== "string" || !body.jobId.trim()) {
          return sendJson(res, 400, { error: "jobId is required and must be a non-empty string" });
        }

        const jobs = await loadJobs(jobsPath);
        const job = findJob(jobs, body.jobId);
        if (!job) return sendJson(res, 404, { error: `Job '${body.jobId}' was not found` });

        await queueWrite(async () => {
          const ids = await readSavedIds(savedPath);
          if (!ids.includes(job.id)) {
            ids.push(job.id);
            await writeSavedIds(savedPath, ids);
          }
        });
        return sendJson(res, 200, { job, saved: true });
      }

      const deleteMatch = url.pathname.match(/^\/api\/saved\/([^/]+)$/);
      if (req.method === "DELETE" && deleteMatch) {
        const jobId = decodeURIComponent(deleteMatch[1]);
        const jobs = await loadJobs(jobsPath);
        if (!findJob(jobs, jobId)) {
          return sendJson(res, 404, { error: `Job '${jobId}' was not found` });
        }

        await queueWrite(async () => {
          const ids = await readSavedIds(savedPath);
          const remainingIds = ids.filter((id) => id !== jobId);
          if (remainingIds.length !== ids.length) await writeSavedIds(savedPath, remainingIds);
        });
        return sendJson(res, 200, { jobId, saved: false });
      }

      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/app.js")) {
        const file = url.pathname === "/" ? "index.html" : "app.js";
        const type = file.endsWith(".html") ? "text/html" : "text/javascript";
        const body = await readFile(new URL(`./public/${file}`, import.meta.url));
        res.writeHead(200, { "content-type": `${type}; charset=utf-8` });
        return res.end(body);
      }

      return sendJson(res, 404, { error: "Not found" });
    } catch (error) {
      if (error.status) return sendJson(res, error.status, { error: error.message });
      console.error(error);
      return sendJson(res, 500, { error: "Something went wrong" });
    }
  });
}

// Started directly (npm start), not imported by a test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(PORT, () => console.log(`Job board on http://localhost:${PORT}`));
}
