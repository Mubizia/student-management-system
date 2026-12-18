# Contract: Storage Keys

The app has no server API. Its persistence contract is the set of `localStorage` keys below.
Only `js/core/storage.js` may read or write them (constitution Principle II).

| Key | Value (JSON) | Written by |
|---|---|---|
| `smit:meta` | `Meta` object | storage (counters, schema version) |
| `smit:courses` | `Course[]` | domain/courses |
| `smit:students` | `Student[]` | domain/students |
| `smit:attendance` | `AttendanceRegister[]` | domain/attendance |
| `smit:payments` | `Payment[]` | domain/fees |
| `smit:activity` | `ActivityEntry[]` (max 50) | domain/activity |

Field definitions: [data-model.md](../data-model.md).

## Rules

1. **Load**: on first access, read every key. Missing keys → empty collections and a new `Meta`.
   Any key that fails `JSON.parse` or basic shape checks → raise `StorageCorruptError(key)`; the UI
   shows a blocking notice offering "Restore from backup" or "Download raw data"; nothing is
   overwritten automatically.
2. **Migrate**: if `meta.schemaVersion` < current, run migrations in order on the in-memory copy,
   then write all keys. If higher than current → refuse to load ("data was created by a newer
   version").
3. **Write**: a save serializes the whole collection and calls `setItem`. On
   `QuotaExceededError`, the in-memory copy is rolled back to its state before the change and
   `StorageFullError` is raised; existing stored data is unchanged.
4. **Multi-step writes** (e.g. delete student → students + attendance + payments + activity):
   collections are written in the order child data first, parent last, and each previous value is
   kept until all writes succeed; on failure, already-written keys are restored to their previous
   value.
5. **Other tabs**: the `storage` event for any `smit:` key reloads the in-memory copy and emits
   `data-changed` so the page can offer a refresh.
6. **Usage**: `usage()` returns characters used by `smit:` keys and a percentage of a 5,000,000
   character budget. Pages show a warning above 80%.
