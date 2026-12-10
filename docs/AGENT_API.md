# WebObsidian Agent API (`/api/v1`)

REST API for AI agents to interact with the vault. Authenticated with an **API key**
created in **Settings → API Keys**. Pass it as either header:

```
Authorization: Bearer wok_xxx
X-API-Key: wok_xxx
```

Scopes: `read`, `write`, `search`. Rate limit: configurable (default 120 req/min/key).
All `{path}` values are vault-relative (URL-encode slashes are fine, e.g. `Notes/Ideas.md`).

## Endpoints

| Method | Path | Scope | Description |
|--------|------|-------|-------------|
| GET | `/api/v1/health` | – | Liveness check |
| GET | `/api/v1/notes?offset=&limit=` | read | List markdown notes (paginated) |
| GET | `/api/v1/notes/{path}` | read | Read a note + parsed metadata + version |
| PUT | `/api/v1/notes/{path}` | write | Create a note, or replace the version you read (see below) |
| PATCH | `/api/v1/notes/{path}` | write | Append (`{ "append": "..." }`); optional `Idempotency-Key` header — see below |
| DELETE | `/api/v1/notes/{path}` | write | Move note to trash |
| GET | `/api/v1/search?q=&limit=` | search | QMD search |
| GET | `/api/v1/backlinks?path=` | read | Notes linking to a path |
| GET | `/api/v1/tags` | read | All tags with counts |

## Create or replace a note

A client supporting older deployments can check `GET /api/v1/health` for
`capabilities.conditionalNoteWrites === true`. Both old and new servers report
version `v1`; a missing capability is not a guarantee of create-only writes.
Never probe by sending a write to a real note.

- **Create:** Send `{"content":"..."}` without `expectedVersion`. The server creates
  the note only if the path is free. An existing note returns `409` and is not changed.
- **Replace:** Read the note with GET. Use its content as your editing base, then send
  `{"content":"...","expectedVersion":"<version from that read>"}`. If the note
  changed or disappeared since that read, PUT returns `409` without writing.
  Re-read and merge before retrying; never attach a fresh token to an old draft unchanged.
- Both successful PUTs return `200` with `{ok, path, version}`. The new version can be
  used for the next edit based on that save. Treat versions as opaque strings.
  Empty content is valid; missing or non-string content and invalid token types return `400`.

**Migrating existing agents:** Versionless PUTs no longer overwrite notes. Clients that
edit existing notes need a read/write key to fetch the editing base. Agents that only
create or append can continue using a write-only key. For append-only changes use PATCH.

## Append: concurrency and `Idempotency-Key`

`PATCH /notes/{path}` reads, joins and writes the note under that note's write lock, so
appends that arrive at the same time (several quick notes, an agent and the web editor) never
drop one another. If the note does not end with a newline, the appended text starts on a new
line; a missing note is created.

Send `Idempotency-Key: <8–64 of A–Z a–z 0–9 _ ->` to make an append safe to retry: when the
same API key sends the same key for the same note again within about an hour — a retry after a
timeout, a double tap, or two copies arriving at once — the text is appended only once and the
repeat still answers `200` with `"deduped": true`. Keys are remembered only after the write
succeeded, in memory (at most 2000, forgotten on restart). A malformed key is treated as no key;
requests without a key behave as before.

```bash
curl -X PATCH -H "X-API-Key: $KEY" -H 'Content-Type: application/json' \
  -H "Idempotency-Key: $(uuidgen | tr -d -)" \
  -d '{"append":"- [ ] call the plumber\n"}' "$BASE/notes/收件箱/速记.md"
```

## Examples

```bash
KEY=wok_your_key_here
BASE=http://localhost:8787/api/v1

# list notes
curl -H "X-API-Key: $KEY" "$BASE/notes?limit=10"

# read a note
curl -H "X-API-Key: $KEY" "$BASE/notes/Welcome.md"

# create a new note (returns 409 if it already exists)
curl -X PUT -H "X-API-Key: $KEY" -H 'Content-Type: application/json' \
  -d '{"content":"# From the agent\n\nHello vault."}' \
  "$BASE/notes/Agent/Generated.md"

# append
curl -X PATCH -H "X-API-Key: $KEY" -H 'Content-Type: application/json' \
  -d '{"append":"\n- a new bullet"}' "$BASE/notes/Agent/Generated.md"

# search (fielded queries supported: tag:, path:, title:)
curl -H "X-API-Key: $KEY" "$BASE/search?q=tag:idea%20graph&limit=5"

# backlinks
curl -H "X-API-Key: $KEY" "$BASE/backlinks?path=Welcome.md"
```

## Response shapes

```jsonc
// GET /notes/{path}
{
  "path": "Welcome.md",
  "content": "...",
  "version": "<opaque version>",
  "title": "Welcome to WebObsidian",
  "frontmatter": { "tags": ["welcome"] },
  "tags": ["welcome", "getting-started"],
  "links": ["Notes/Ideas"]
}

// PUT /notes/{path}
{ "ok": true, "path": "Welcome.md", "version": "<new opaque version>" }

// PATCH /notes/{path}   ("deduped" only on a repeated Idempotency-Key)
{ "ok": true, "path": "收件箱/速记.md", "size": 1834, "deduped": true }

// GET /search
{ "query": "graph", "hits": [
  { "path": "Notes/Ideas.md", "title": "Ideas", "score": 4.2, "tags": ["idea"], "snippet": "..." }
] }
```
