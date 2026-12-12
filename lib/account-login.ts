import "server-only";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { loginEmail } from "@/lib/login-email.mjs";

/**
 * 事前に発行したアカウント ID とパスワードでログインし、成功したかどうかだけを返す。
 * Auth のメールアドレスはログイン ID から決まる（lib/login-email.mjs）ので、service role key で検索しない（#98）。
 */
export async function signInWithAccountId(loginId: string, password: string): Promise<boolean> {
  try {
    if (typeof loginId !== "string" || !loginId.trim() || typeof password !== "string" || !password) return false;
    const id = loginId.trim();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !publishableKey) return false;

    // An isolated jar prevents initialization/refresh of a previous account's
    // session. SDK auth events may write here, but cannot touch response cookies.
    const cookieName = `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
    const pending = new Map<string, { name: string; value: string; options: CookieOptions }>();
    const client = createServerClient(url, publishableKey, {
      cookieOptions: { name: cookieName },
      auth: { storageKey: cookieName },
      cookies: {
        getAll: () => [...pending.values()].map(({ name, value }) => ({ name, value })),
        setAll: (values) => {
          for (const value of values) pending.set(value.name, { ...value, options: { ...value.options } });
        },
      },
    });
    // Finish constructor initialization before sign-in so INITIAL_SESSION
    // recovery cannot race the newly authenticated account's storage.
    const initialized = await client.auth.initialize();
    if (initialized.error) return false;
    const { data, error } = await client.auth.signInWithPassword({ email: loginEmail(id), password });
    const userId = data?.user?.id;
    if (error || !userId || data.session?.user?.id !== userId || !data.session.access_token || !data.session.refresh_token) return false;
    // The new session reads its own accounts row (RLS). Only an Auth user whose
    // accounts row carries exactly this login ID may sign in.
    const { data: account, error: accountError } = await client.from("accounts").select("login_id").eq("id", userId).maybeSingle();
    if (accountError || account?.login_id !== id) return false;
    const isSessionCookie = (name: string) => name === cookieName || (name.startsWith(cookieName + ".") && /^\d+$/.test(name.slice(cookieName.length + 1)));
    if (![...pending.values()].some(({ name, value }) => isSessionCookie(name) && value)) return false;

    const store = await cookies();
    // The isolated jar could not see old chunks. Expire only obsolete chunks for
    // this project's auth cookie, after the account check has succeeded.
    const obsolete = store.getAll().filter(({ name }) => isSessionCookie(name) && !pending.has(name));
    for (const { name } of obsolete) store.set(name, "", { path: "/", maxAge: 0 });
    for (const { name, value, options } of pending.values()) store.set(name, value, options);
    return true;
  } catch {
    // Never return or log IDs, passwords, Auth emails, keys or upstream errors.
    return false;
  }
}
