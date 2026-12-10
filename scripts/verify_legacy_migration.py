"""Verify the legacy export and import against isolated PostgreSQL databases."""

from __future__ import annotations

import socket
import subprocess
import tempfile
from pathlib import Path

from verify_core_schema import find_bin, run


ROOT = Path(__file__).resolve().parents[1]
LEGACY = ROOT / "supabase/legacy"
VERIFY_AUTH_SCHEMA = """
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
"""


def main() -> None:
    initdb, pg_ctl, psql = (find_bin(name) for name in ("initdb", "pg_ctl", "psql"))
    with tempfile.TemporaryDirectory(prefix="chemstock-legacy-") as temporary:
        work = Path(temporary)
        data = work / "data"
        run([initdb, "-D", str(data), "-A", "trust", "-U", "postgres"])
        with socket.socket() as available_port:
            available_port.bind(("127.0.0.1", 0))
            port = str(available_port.getsockname()[1])
        try:
            run([pg_ctl, "-D", str(data), "-o", f"-F -p {port} -k {work} -c listen_addresses=''",
                 "-l", str(work / "postgres.log"), "start"])
            base = [psql, "-X", "-h", str(work), "-p", port, "-U", "postgres", "-v", "ON_ERROR_STOP=1"]

            def sql(database: str, statement: str) -> str:
                return run(base + ["-d", database, "-At", "-c", statement]).splitlines()[-1]

            sql("postgres", "create database legacy")
            sql("postgres", "create database dx")
            run(base + ["-d", "legacy", "-f", str(ROOT / "supabase/setup.sql")])
            sql("legacy", """
                update public.inventory set amount = 7.25
                where id = (select min(id::text)::uuid from public.inventory);
                insert into public.inventory_logs (inventory_id, change_amount, user_name, created_at)
                select id, -1.25, '旧版の操作者', '2026-01-01T12:34:56Z'
                from public.inventory where amount = 7.25;
            """)
            sql("dx", """
                create role anon;
                create role authenticated;
                create role service_role;
            """)
            sql("dx", VERIFY_AUTH_SCHEMA)
            for migration in sorted((ROOT / "supabase/migrations").glob("*.sql")):
                run(base + ["-d", "dx", "-f", str(migration)])

            def transfer() -> subprocess.CompletedProcess[str]:
                snapshot = run(base + ["-d", "legacy", "--csv", "-f", str(LEGACY / "export.sql")])
                return subprocess.run(
                    base + ["-d", "dx", "-f", str(LEGACY / "import.sql")],
                    input=snapshot + "\n", capture_output=True, text=True, check=False,
                )

            sql("legacy", "update public.inventory set amount = -1 where amount = 7.25")
            result = transfer()
            assert result.returncode != 0 and "check constraint" in result.stderr, result.stderr
            assert sql("dx", "select count(*) from public.rooms") == "0"
            sql("legacy", "update public.inventory set amount = 7.25 where amount = -1")

            result = transfer()
            assert result.returncode == 0, result.stderr
            inventory_columns = "select id, room_id, solvent_id, amount, last_updated from public.inventory order by id"
            assert sql("legacy", f"select json_agg(i) from ({inventory_columns}) i") == sql(
                "dx", f"select json_agg(i) from ({inventory_columns}) i"
            )
            assert sql("dx", "select count(*) from public.inventory where opening_amount <> amount") == "0"
            assert sql("dx", "select count(*) from public.inventory_logs") == "0"
            log_columns = "select id, inventory_id, change_amount, user_name, created_at from public"
            assert sql("legacy", f"{log_columns}.inventory_logs") == sql("dx", f"{log_columns}.legacy_inventory_logs")
            assert sql("dx", "select enabled from private.email_notification_config") == "f"

            sql("dx", """
                insert into auth.users values
                  ('00000000-0000-0000-0000-000000000001'),
                  ('00000000-0000-0000-0000-000000000002'),
                  ('00000000-0000-0000-0000-000000000003');
                insert into public.accounts (id, room_id, login_id, role)
                select '00000000-0000-0000-0000-000000000001', room_id, 'own', 'lab'
                from public.inventory where amount = 7.25;
                insert into public.accounts (id, room_id, login_id, role)
                select '00000000-0000-0000-0000-000000000002', id, 'other', 'lab'
                from public.rooms where id <> (select room_id from public.inventory where amount = 7.25)
                order by id limit 1;
                insert into public.accounts (id, login_id, role)
                values ('00000000-0000-0000-0000-000000000003', 'global', 'global_admin');
            """)
            for account, count in [(1, "1"), (2, "0"), (3, "1"), (4, "0")]:
                assert sql("dx", f"""
                    set role authenticated;
                    set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000{account}';
                    select count(*) from public.legacy_inventory_logs;
                """) == count
            assert sql("dx", """
                select has_table_privilege('anon', 'public.legacy_inventory_logs', 'select')
                    or has_table_privilege('authenticated', 'public.legacy_inventory_logs', 'insert,update,delete,truncate')
                    or has_table_privilege('service_role', 'public.legacy_inventory_logs', 'insert,update,delete,truncate')
            """) == "f"
            result = transfer()
            assert result.returncode != 0 and "empty DX destination" in result.stderr, result.stderr
            assert sql("dx", "select count(*) from public.legacy_inventory_logs") == "1"
            print("Legacy export/import, rollback, re-import guard and history permissions passed.")

            sql("postgres", "create database in_place template legacy")
            sql("in_place", VERIFY_AUTH_SCHEMA)
            sql("in_place", "insert into auth.users values ('00000000-0000-0000-0000-000000000001')")
            upgrade = base + [
                "-d", "in_place", "-v", "admin_uid=00000000-0000-0000-0000-000000000001",
                "-f", str(LEGACY / "upgrade_in_place.sql"),
            ]
            run(upgrade)
            assert sql("in_place", "select to_regclass('public.accounts') is null") == "t"
            assert sql("in_place", "select to_regnamespace('chemstock_legacy') is null") == "t"
            assert sql("in_place", "select count(*) from public.inventory_logs") == "1"

            run(upgrade + ["-v", "apply=true"])
            assert sql("in_place", "select count(*) from auth.users") == "1"
            assert sql("in_place", """
                select login_id, role, room_id is null from public.accounts
                where id = '00000000-0000-0000-0000-000000000001'
            """) == "chemstock-admin|global_admin|t"
            assert sql("in_place", f"select json_agg(i) from ({inventory_columns}) i") == sql(
                "legacy", f"select json_agg(i) from ({inventory_columns}) i"
            )
            assert sql("in_place", f"{log_columns}.legacy_inventory_logs") == sql(
                "legacy", f"{log_columns}.inventory_logs"
            )
            assert sql("in_place", "select count(*) from chemstock_legacy.inventory_logs") == "1"
            assert sql("in_place", "select count(*) from public.inventory_logs") == "0"
            assert sql("in_place", "select enabled from private.email_notification_config") == "f"
            assert sql("in_place", """
                select has_schema_privilege('anon', 'chemstock_legacy', 'usage')
                    or has_schema_privilege('authenticated', 'chemstock_legacy', 'usage')
                    or has_schema_privilege('service_role', 'chemstock_legacy', 'usage')
            """) == "f"
            result = subprocess.run(upgrade + ["-v", "apply=true"], capture_output=True, text=True, check=False)
            assert result.returncode != 0 and "original ChemStock schema" in result.stderr, result.stderr
            print("In-place rehearsal, committed import, archive access and repeat-run guard passed.")
        finally:
            if (data / "postmaster.pid").exists():
                run([pg_ctl, "-D", str(data), "-m", "fast", "stop"])


if __name__ == "__main__":
    main()
