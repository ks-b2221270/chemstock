#!/usr/bin/env python3
"""Generate lib/database.types.ts from supabase/migrations (#55).

マイグレーションを一時的な PostgreSQL に適用し、Supabase CLI の型生成で
public スキーマの型定義を作る。Docker も接続先の Supabase も使わない。

Run with:
  python3 scripts/gen_db_types.py          # lib/database.types.ts を書き直す
  python3 scripts/gen_db_types.py --check  # 生成結果とファイルが違えば失敗する（CI 用）
Requires initdb, pg_ctl, psql (PG_BIN_DIR で場所を指定できる) and the Supabase CLI.
"""

from __future__ import annotations

import argparse
import difflib
import os
import runpy
import shutil
import socket
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "lib/database.types.ts"
HEADER = (
    "// このファイルは scripts/gen_db_types.py が supabase/migrations から生成する。手で編集しない。\n"
    "// マイグレーションを変えたら `npm run db:types` で作り直す（CI は `--check` で差分を確かめる）。\n"
)

# Supabase が用意するロールと auth スキーマの代わり（scripts/verify_inventory_commands.py と同じ）
SUPABASE_STUBS = """
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
"""


def find_bin(name: str) -> str:
    return runpy.run_path(str(ROOT / "scripts/verify_core_schema.py"))["find_bin"](name)


def run(command: list[str], cwd: Path | None = None, env: dict[str, str] | None = None) -> str:
    completed = subprocess.run(command, capture_output=True, text=True, check=False, cwd=cwd, env=env)
    if completed.returncode:
        raise RuntimeError(f"{' '.join(command[:3])} failed: {completed.stderr.strip()}")
    return completed.stdout


def generate() -> str:
    supabase = shutil.which("supabase")
    if not supabase:
        raise RuntimeError("supabase CLI not found; install it (https://supabase.com/docs/guides/cli)")
    initdb, pg_ctl, psql = (find_bin(name) for name in ("initdb", "pg_ctl", "psql"))
    with tempfile.TemporaryDirectory(prefix="chemstock-types-") as temporary:
        work = Path(temporary)
        data, socket_dir = work / "data", work / "socket"
        socket_dir.mkdir()
        run([initdb, "-D", str(data), "-A", "trust", "-U", "postgres"])
        with socket.socket() as available:
            available.bind(("127.0.0.1", 0))
            port = str(available.getsockname()[1])
        run([pg_ctl, "-D", str(data), "-o", f"-F -p {port} -k {socket_dir} -c listen_addresses=127.0.0.1",
             "-l", str(work / "postgres.log"), "start"])
        try:
            base = [psql, "-X", "-q", "-h", str(socket_dir), "-p", port, "-U", "postgres",
                    "-d", "postgres", "-v", "ON_ERROR_STOP=1"]
            run(base + ["-c", SUPABASE_STUBS])
            for migration in sorted((ROOT / "supabase/migrations").glob("*.sql")):
                run(base + ["-f", str(migration)])
            # 一時 DB は TLS を使わない。CLI が TLS を試した警告を標準出力に混ぜないよう、最初から無効にする
            types = run([supabase, "gen", "types", "typescript", "--schema", "public",
                         f"--remote=postgresql://postgres@127.0.0.1:{port}/postgres?sslmode=disable"],
                        cwd=work, env={**os.environ, "PGSSLMODE": "disable"})
        finally:
            subprocess.run([pg_ctl, "-D", str(data), "-m", "fast", "stop"], capture_output=True, check=False)
    # CLI の案内などが型定義の前に出ても、ファイルに入れない
    start = types.find("export type Json")
    if start < 0:
        raise RuntimeError("supabase gen types returned no type definitions")
    return HEADER + types[start:].rstrip() + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true", help="fail if lib/database.types.ts is out of date")
    args = parser.parse_args()
    try:
        types = generate()
    except RuntimeError as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 1
    if args.check:
        current = OUTPUT.read_text(encoding="utf-8") if OUTPUT.exists() else ""
        if current != types:
            diff = difflib.unified_diff(current.splitlines(), types.splitlines(), "lib/database.types.ts", "generated", lineterm="")
            print("\n".join(list(diff)[:80]), file=sys.stderr)
            print("lib/database.types.ts is out of date. Run `npm run db:types` and commit the result.", file=sys.stderr)
            return 1
        print("lib/database.types.ts is up to date.")
        return 0
    OUTPUT.write_text(types, encoding="utf-8")
    print(f"wrote {OUTPUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
