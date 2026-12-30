const jobsList = document.getElementById("jobs");
const savedList = document.getElementById("saved-jobs");
const searchInput = document.getElementById("search");
const jobsCount = document.getElementById("jobs-count");
const savedCount = document.getElementById("saved-count");
const status = document.getElementById("status");

let savedIds = new Set();
let visibleJobs = [];
let savedJobs = [];

function setStatus(message = "", isError = false) {
  status.textContent = message;
  status.classList.toggle("error", isError);
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "The request could not be completed");
  return data;
}

function createJobCard(job, actionLabel, action, secondary = false) {
  const item = document.createElement("li");
  item.className = "job";

  const copy = document.createElement("div");
  copy.className = "job-copy";

  const title = document.createElement("p");
  title.className = "job-title";
  title.textContent = job.title;

  const meta = document.createElement("p");
  meta.className = "job-meta";
  meta.textContent = `${job.company} · ${job.location}`;

  const stipend = document.createElement("p");
  stipend.className = "job-stipend";
  stipend.textContent = `₹${Number(job.stipend).toLocaleString("en-IN")} per month`;

  copy.append(title, meta, stipend);

  const button = document.createElement("button");
  button.type = "button";
  button.className = secondary ? "secondary" : "";
  button.textContent = actionLabel;
  button.dataset.action = action;
  button.dataset.jobId = job.id;

  item.append(copy, button);
  return item;
}

function renderJobs() {
  jobsList.replaceChildren();
  jobsCount.textContent = String(visibleJobs.length);

  if (visibleJobs.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No jobs match your search.";
    jobsList.append(empty);
    return;
  }

  for (const job of visibleJobs) {
    const isSaved = savedIds.has(job.id);
    jobsList.append(createJobCard(job, isSaved ? "Saved" : "Save", "save", isSaved));
  }
}

function renderSavedJobs() {
  savedList.replaceChildren();
  savedCount.textContent = String(savedJobs.length);

  if (savedJobs.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "You haven't saved any jobs yet. Select Save on a job to keep it here.";
    savedList.append(empty);
    return;
  }

  for (const job of savedJobs) {
    savedList.append(createJobCard(job, "Remove", "remove", true));
  }
}

async function refreshSavedJobs() {
  savedJobs = await requestJson("/api/saved");
  savedIds = new Set(savedJobs.map((job) => job.id));
  renderSavedJobs();
  renderJobs();
}

async function loadJobs(query = "") {
  visibleJobs = await requestJson(`/api/jobs?q=${encodeURIComponent(query)}`);
  renderJobs();
}

async function handleListClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button || button.disabled) return;

  const { action, jobId } = button.dataset;
  button.disabled = true;
  setStatus(action === "save" ? "Saving job…" : "Removing saved job…");

  try {
    if (action === "save") {
      await requestJson("/api/saved", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      setStatus("Job saved successfully.");
    } else {
      await requestJson(`/api/saved/${encodeURIComponent(jobId)}`, { method: "DELETE" });
      setStatus("Job removed from your saved list.");
    }
    await refreshSavedJobs();
  } catch (error) {
    setStatus(error.message, true);
    button.disabled = false;
  }
}

let searchTimer;
searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    try {
      await loadJobs(searchInput.value);
      setStatus();
    } catch (error) {
      setStatus(error.message, true);
    }
  }, 180);
});

jobsList.addEventListener("click", handleListClick);
savedList.addEventListener("click", handleListClick);

async function initialize() {
  try {
    await Promise.all([loadJobs(), refreshSavedJobs()]);
    setStatus();
  } catch (error) {
    setStatus(error.message, true);
  }
}

initialize();
