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
    category TEXT NOT NULL CHECK (category IN ('case','method','prompt','scout')),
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
    title TEXT NOT NULL, url TEXT NOT NULL, supports TEXT,
    PRIMARY KEY (entry_id, position)
);
CREATE TABLE related (
    entry_id TEXT NOT NULL REFERENCES entries(id), position INTEGER NOT NULL,
    target_id TEXT NOT NULL REFERENCES entries(id),
    PRIMARY KEY (entry_id, target_id), UNIQUE (entry_id, position)
);
CREATE TABLE scout_studies (
    entry_id TEXT PRIMARY KEY REFERENCES entries(id), platform TEXT NOT NULL, format TEXT NOT NULL,
    creator TEXT NOT NULL, source_ip TEXT NOT NULL, reach_unit TEXT NOT NULL, reach_as_of TEXT NOT NULL,
    reach_text TEXT NOT NULL, scene TEXT NOT NULL, feedback_type TEXT NOT NULL, feedback TEXT NOT NULL,
    mechanism TEXT NOT NULL, countercheck TEXT NOT NULL, criterion TEXT NOT NULL, prompt_evidence TEXT
);
CREATE TABLE scout_media (
    entry_id TEXT PRIMARY KEY REFERENCES scout_studies(entry_id),
    watch_url TEXT, watch_label TEXT, media_json TEXT NOT NULL
);
CREATE TABLE scout_frames (
    entry_id TEXT NOT NULL REFERENCES scout_media(entry_id), position INTEGER NOT NULL,
    image TEXT NOT NULL, kind TEXT NOT NULL, caption TEXT NOT NULL, credit TEXT NOT NULL, source_url TEXT NOT NULL,
    PRIMARY KEY(entry_id, position)
);
CREATE TABLE scout_voices (
    entry_id TEXT NOT NULL REFERENCES scout_media(entry_id), position INTEGER NOT NULL,
    theme TEXT NOT NULL, paraphrase TEXT NOT NULL, locator TEXT NOT NULL, source_url TEXT NOT NULL,
    PRIMARY KEY(entry_id, position)
);
PRAGMA user_version = 2;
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


SCOUT_FILES = ("drama.json", "aigc.json", "longform.json")


def scout_entry(study):
    for name in ("id", "title", "platform", "format", "author", "sourceIP", "scene",
                 "hypothesis", "countercheck", "transfer"):
        required_string(study, name)
    for name, members in (("reach", ("unit", "asOf", "text")), ("audience", ("kind", "text"))):
        if not isinstance(study.get(name), dict):
            raise ValueError(f"{name} must be an object")
        for member in members:
            required_string(study[name], member)
    if not isinstance(study.get("sources"), list) or not study["sources"]:
        raise ValueError("missing study sources")
    return dict(id=study["id"], title=study["title"], category="scout", summary=study["hypothesis"],
                method=study["transfer"], limit=study["countercheck"], evidence=study["scene"],
                tags=[study["platform"], study["format"], *("review:" + focus for focus in study.get("reviewFocus", []))],
                study_data=study,
                sources=[dict(title=required_string(s,"label"), url=required_string(s,"url"),
                              supports=required_string(s,"supports")) for s in study["sources"]])


def read_entries(directory):
    rows = []
    ids = set()
    files = {**INPUTS, **{"../scout-studies/" + name: {"scout"} for name in SCOUT_FILES}}
    for name, allowed in files.items():
        data = json.loads((directory / name).read_text(encoding="utf-8-sig"))
        if not isinstance(data, list):
            raise ValueError(f"{name} must contain an array")
        for i, row in enumerate(data):
            try:
                if allowed == {"scout"}:
                    row = scout_entry(row)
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


MEDIA_FILES = tuple(name.replace(".json", "-media.json") for name in SCOUT_FILES)


def public_url(value):
    parsed = urlsplit(value)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError(f"invalid media source {value!r}")
    return value


def insert_scout_media(db, directory):
    for name in MEDIA_FILES:
        data = json.loads((directory.parent / "scout-studies" / name).read_text(encoding="utf-8-sig"))
        for media in data:
            key = required_string(media, "id")
            watch = media.get("watchUrl")
            db.execute("INSERT INTO scout_media VALUES (?,?,?,?)", (
                key, public_url(watch) if watch else None, media.get("watchLabel"), db_text(media)))
            frames = list(media.get("frames", []))
            if media.get("image") and not any(frame["image"] == media["image"] for frame in frames):
                frames.insert(0, media)
            for position, frame in enumerate(frames):
                image = required_string(frame, "image")
                if not image.startswith("/study-media/scout-") or Path(image).name != image.split("/")[-1] or ".." in image or not (directory.parents[1] / image[1:]).is_file():
                    raise ValueError(f"missing or invalid research frame {image}")
                db.execute("INSERT INTO scout_frames VALUES (?,?,?,?,?,?,?)", (
                    key, position, image, required_string(frame,"kind"), required_string(frame,"caption"),
                    required_string(frame,"credit"), public_url(required_string(frame,"sourceUrl"))))
            for position, voice in enumerate(media.get("voices", [])):
                db.execute("INSERT INTO scout_voices VALUES (?,?,?,?,?,?)", (
                    key, position, required_string(voice,"theme"), required_string(voice,"text"),
                    voice.get("locator") or required_string(voice,"date"), public_url(required_string(voice,"sourceUrl"))))


def build(directory, output):
    sources = [directory / name for name in INPUTS] + [directory.parent / "scout-studies" / name for name in SCOUT_FILES]
    sources.extend(directory.parent / "scout-studies" / name for name in MEDIA_FILES)
    if output.resolve() in {source.resolve() for source in sources}:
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
                db.executemany("INSERT INTO sources VALUES (?,?,?,?,?)", (
                    (row["id"], i, s["title"], s["url"], s.get("supports")) for i, s in enumerate(row["sources"])
                ))
                if row["category"] == "scout":
                    s = row["study_data"]
                    db.execute("INSERT INTO scout_studies VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (
                        s["id"], s["platform"], s["format"], s["author"], s["sourceIP"],
                        s["reach"]["unit"], s["reach"]["asOf"], s["reach"]["text"], s["scene"],
                        s["audience"]["kind"], s["audience"]["text"], s["hypothesis"],
                        s["countercheck"], s["transfer"], s.get("promptEvidence"),
                    ))
            for _, row in rows:
                db.executemany("INSERT INTO related VALUES (?,?,?)", (
                    (row["id"], i, target) for i, target in enumerate(row.get("related", []))
                ))
            insert_scout_media(db, directory)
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
