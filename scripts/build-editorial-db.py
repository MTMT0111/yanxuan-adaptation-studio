"""Build a portable SQLite edition of the editorial library (Python stdlib only)."""

import argparse
import json
import os
from pathlib import Path
import sqlite3
import tempfile
from contextlib import closing
from urllib.parse import urlsplit


DATA = Path(__file__).resolve().parents[1] / "research" / "editorial-library"
INPUTS = {
    "cases.json": {"case"},
    "craft.json": {"method", "prompt"},
    "workshop.json": {"method", "prompt"},
}
SCHEMA = """
CREATE TABLE entries (
    id TEXT PRIMARY KEY NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('case','method','prompt')),
    title TEXT NOT NULL, summary TEXT NOT NULL, method TEXT NOT NULL,
    "limit" TEXT NOT NULL, example TEXT, evidence TEXT, checked_at TEXT,
    study TEXT, source_file TEXT NOT NULL, record_json TEXT NOT NULL
);
CREATE INDEX entries_by_category ON entries(category);
CREATE TABLE tags (
    entry_id TEXT NOT NULL REFERENCES entries(id), tag TEXT NOT NULL,
    PRIMARY KEY (entry_id, tag)
);
CREATE INDEX entries_by_tag ON tags(tag);
CREATE TABLE sources (
    entry_id TEXT NOT NULL REFERENCES entries(id), position INTEGER NOT NULL,
    title TEXT NOT NULL, url TEXT NOT NULL,
    PRIMARY KEY (entry_id, position)
);
CREATE TABLE related (
    entry_id TEXT NOT NULL REFERENCES entries(id), position INTEGER NOT NULL,
    target_id TEXT NOT NULL REFERENCES entries(id),
    PRIMARY KEY (entry_id, target_id), UNIQUE (entry_id, position)
);
PRAGMA user_version = 1;
"""


def required_string(record, name):
    value = record.get(name)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{name} must be nonempty text")
    return value


def validate_row(row, allowed):
    if not isinstance(row, dict):
        raise ValueError("expected an object")
    for key in ("id", "title", "category", "summary", "method", "limit"):
        required_string(row, key)
    if row["category"] not in allowed:
        raise ValueError(f"unexpected category {row['category']!r}")
    for key in ("tags", "related"):
        values = row.get(key, [] if key == "related" else None)
        if not isinstance(values, list) or not all(isinstance(v, str) and v.strip() for v in values):
            raise ValueError(f"{key} must be a list of nonempty strings")
        if len(set(values)) != len(values):
            raise ValueError(f"duplicate {key}")
    if not isinstance(row.get("sources"), list) or not row["sources"]:
        raise ValueError("missing sources")
    for source in row["sources"]:
        if not isinstance(source, dict):
            raise ValueError("invalid source")
        required_string(source, "title")
        url = required_string(source, "url")
        parsed = urlsplit(url)
        if (parsed.scheme not in ("http", "https") or not parsed.hostname
                or parsed.username is not None or parsed.password is not None
                or any(char.isspace() or ord(char) < 32 for char in url)):
            raise ValueError(f"invalid public source URL {url!r}")
        # Accessing .port also checks malformed or out-of-range ports.
        _ = parsed.port
    if row.get("study") and not (isinstance(row["study"], str) and row["study"].startswith("#study-")
                                 and row["study"][7:].strip() and not any(c.isspace() for c in row["study"])):
        raise ValueError("invalid study route")


def read_entries(directory):
    rows = []
    ids = set()
    for name, allowed in INPUTS.items():
        data = json.loads((directory / name).read_text(encoding="utf-8-sig"))
        if not isinstance(data, list):
            raise ValueError(f"{name} must contain an array")
        for i, row in enumerate(data):
            try:
                validate_row(row, allowed)
                if row["id"] in ids:
                    raise ValueError(f"duplicate id {row['id']!r}")
            except ValueError as exc:
                raise ValueError(f"{name}[{i}]: {exc}") from exc
            ids.add(row["id"])
            rows.append((name, row))
    for name, row in rows:
        for target in row.get("related", []):
            if target not in ids:
                raise ValueError(f"{name}: {row['id']} references unknown entry {target!r}")
    return rows


def db_text(value):
    if value is None or isinstance(value, str):
        return value
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def build(directory, output):
    if output.resolve() in {(directory / name).resolve() for name in INPUTS}:
        raise ValueError("the output must be separate from the source files")
    rows = read_entries(directory)
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=output.parent, suffix=".tmp", delete=False) as tmp:
        temp_path = Path(tmp.name)
    try:
        with closing(sqlite3.connect(temp_path)) as db, db:
            db.execute("PRAGMA foreign_keys = ON")
            db.executescript(SCHEMA)
            for filename, row in rows:
                db.execute('INSERT INTO entries VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', (
                    row["id"], row["category"], row["title"], row["summary"], row["method"], row["limit"],
                    db_text(row.get("example")), db_text(row.get("evidence")), db_text(row.get("checkedAt")),
                    row.get("study"), filename, db_text(row),
                ))
                db.executemany("INSERT INTO tags VALUES (?,?)", ((row["id"], t) for t in row["tags"]))
                db.executemany("INSERT INTO sources VALUES (?,?,?,?)", (
                    (row["id"], i, s["title"], s["url"]) for i, s in enumerate(row["sources"])
                ))
            for _, row in rows:
                db.executemany("INSERT INTO related VALUES (?,?,?)", (
                    (row["id"], i, target) for i, target in enumerate(row.get("related", []))
                ))
        os.replace(temp_path, output)
    finally:
        temp_path.unlink(missing_ok=True)
    return len(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path, help="destination SQLite file")
    args = parser.parse_args()
    try:
        count = build(DATA, args.output)
    except (ValueError, OSError, sqlite3.Error) as exc:
        parser.exit(1, f"build-editorial-db: {exc}\n")
    print(f"Built {count} editorial entries.")
