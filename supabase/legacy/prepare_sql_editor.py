"""Render the in-place migration as a single query for Supabase SQL Editor."""

import argparse
from pathlib import Path
from uuid import UUID


def render(admin_uid: UUID, apply: bool) -> str:
    script = Path(__file__).with_name("upgrade_in_place.sql")
    source = script.read_text(encoding="utf-8")
    _, body = source.split("\nbegin;\n", 1)
    body, footer = body.split("\n\\if :{?admin_uid}\n", 1)
    registration, _ = footer.split("\n\\endif\n", 1)
    parts = ["begin;"]
    for line in body.splitlines():
        if line.startswith("\\ir "):
            migration = script.parent / line.removeprefix("\\ir ")
            parts.append(migration.read_text(encoding="utf-8").rstrip())
        else:
            parts.append(line)
    parts.append(registration.replace(":'admin_uid'", f"'{admin_uid}'"))
    parts.append("commit;" if apply else "rollback;")
    return "\n".join(parts) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--admin-uid", type=UUID, required=True)
    parser.add_argument("--apply", action="store_true", help="Commit instead of rolling back.")
    args = parser.parse_args()
    print(render(args.admin_uid, args.apply), end="")
