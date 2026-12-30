# Job board — saved jobs

A small job board built with Node.js and browser-native JavaScript. The jobs and
companies are fictional sample data.

## What I built

- Added a **Save** action to each job and a **Saved jobs** section on the same page.
- Added a remove action for saved jobs.
- Added `POST /api/saved`, `GET /api/saved`, and `DELETE /api/saved/:jobId`.
- Persisted saved job IDs in `saved.json`, so saved jobs remain after a page reload
  or server restart.
- Prevented duplicate saves and returned clear errors for unknown job IDs and
  invalid request bodies.
- Added automated API tests using Node's built-in test runner.

## How to run

Requires Node.js 20 or newer. No packages need to be installed.

```sh
npm start
```

Open <http://localhost:3000>.

## How to run the tests

```sh
npm test
```

The tests start an isolated local server and use a temporary JSON file, so they do
not change the sample app's `saved.json` data.

## One design decision

I store only job IDs in `saved.json`, rather than copying complete job objects.
The jobs remain the single source of truth in `jobs.json`; the saved list looks up
those IDs when it is requested. This avoids stale copies if job details change and
keeps the persistence format small. Writes are serialized and saved through a
temporary file before replacing `saved.json` to reduce the chance of a partial file.

## What I would do next

For a larger application, I would add user accounts so each person has a separate
saved list, stronger request validation, and persistence backed by a database.
I would also add browser-level tests for the save/remove interactions and improve
keyboard and screen-reader testing.

## Development note

AI assistance (ChatGPT) was used to help draft parts of the implementation and test
cases. I reviewed the code, ran the automated tests, and checked the API behaviour.
I can explain the design decisions and the request flow in the submitted code.

## Demo Video

Watch the application demonstration here:

[**View Job Board Demo Video**](https://drive.google.com/drive/folders/1bONvu6XbeThgXrSKQfTPJzwnr5U-Kplk?usp=sharing)

The demo covers:
- Job listings and search functionality
- Saving jobs
- Viewing Saved Jobs
- Removing saved jobs
- Saved jobs persistence after page refresh
