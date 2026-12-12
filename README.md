# ChemStock

大学の研究室・溶媒庫向け溶媒在庫管理アプリ。画面設計は [UI案](docs/UI案.md)、画面遷移は [画面遷移図](docs/画面遷移図.md) に記載しています。

## 画面を確認する（ローカル Supabase とシード）

画面の確認は、ローカルの Supabase に合成データ（シード）を入れて、実際にログインして行います。保存はアプリと同じ Command RPC・RLS を通るので、在庫・履歴・監査ログが本番と同じ規則で更新されます。Docker Desktop と [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) が必要です。

```bash
npm ci
npm run db:local:start   # 初回はイメージの取得に数分かかる。マイグレーションと supabase/seed.sql を投入する
npm run dev:local        # ローカル Supabase の接続先と鍵を環境変数で渡して next dev を起動する
```

`http://localhost:3000/` を開き、次のアカウントでログインします。パスワードはどれもローカル専用の `chemstock-local` です。

| 権限 | アカウントID | 所属 |
|---|---|---|
| 研究室（`lab`） | `test-lab` | 山田研 |
| 溶媒庫管理（`solvent_room_admin`） | `test-solvent-admin` | 山田研 |
| 全体管理者（`global_admin`） | `test-admin` | なし（研究室を選んで操作） |

- シードには研究室 2 つ（山田研・鈴木研）、溶媒 5 種、在庫 6 件、約 45 日分の入出庫履歴が入っています。下限以下の在庫（アセトン）、予測なしの在庫（トルエン）、取消済みの履歴、指定数量の超過通知を最初から確認できます。
- 操作してデータが変わったら `npm run db:local:reset` でシード直後の状態に戻せます。使い終わったら `npm run db:local:stop` で止めます。
- `npm run verify:local` は、3 ロールのログインと在庫の 5 操作（記録・取消・訂正・下限値変更・利用停止）を Auth・Data API 経由で確かめます。データを書き換えるので、終わったら `db:local:reset` を実行します。CI でも同じ検証を流しています。
- `npm run e2e` は、ブラウザー（Playwright・幅 375px）でシードの DB に実際にログインし、在庫の 5 操作を画面から実行して、在庫・履歴・監査ログが更新されることを確かめます。3 ロールの表示も見ます。事前に `db:local:reset` でシード直後の状態にしてください。初回は `npx playwright install chromium` でブラウザーを入れます。スクリーンショットは `test-results/screens/` に出ます。CI でも同じテストを流し、スクリーンショットを成果物（e2e-results）として保存しています。
- `npm run e2e:screens` は、3 ロールで全画面を幅 375px で撮り、基準の画像と比べます（読み取りだけ）。PR の CI では、ベースブランチのアプリで基準を撮って PR のアプリと比べ、差があると失敗します（ジョブ「画面の比較（375px）」）。差が出た画面の比較画像は成果物 `screens-compare` に残ります。手元で比べるときは、変更前に `npm run e2e:screens -- --update-snapshots=all` で基準を撮り（`test-results/screens-baseline/` に保存）、変更後に `npm run e2e:screens` を実行します。
- `npm run e2e:bulk` は、入出庫の履歴が 1 万件ある DB で主要な画面（ホーム・在庫・在庫一覧・詳細・入出庫履歴・グラフ・利用履歴分析）を開き、画面ごとに読み込む履歴が 50 件以内であることを確かめます（読み取りだけ）。事前に `db:local:reset` → `npm run db:local:bulk-logs` で履歴を足します（`scripts/bulk_logs.sql`。アプリと同じ Command で記録するので在庫量は変わりません）。psql が PATH にないときは `PG_BIN_DIR` に PostgreSQL の bin を指定します。終わったら `db:local:reset` で戻します。CI でも流しています。
- `dev:local` は `.env*` ファイルを読み書きしません。`supabase status` の値を `next dev` の環境変数として渡すだけです（Next.js は設定済みの環境変数を `.env.local` で上書きしません）。
- シードのアカウントとパスワードはローカル専用です。共有の開発プロジェクトや本番にはシードを流しません（`supabase db push` は既定でシードを含めません）。

チーム向けには、主要操作を順番にたどれる [追加機能の操作フロー](docs/チーム共有_実装機能ガイド.html) と [画面遷移マップ](docs/ui-mockup/画面遷移マップ.html) を用意しています。HTMLは単体でも閲覧できます。操作を試す場合は上の手順でローカル Supabase を起動してください。

## 環境

ローカル・検証環境・本番の 3 つに分けます（2026-12-12 決定、#52）。

| | ローカル | 検証環境 | 本番 |
|---|---|---|---|
| Supabase | `supabase start`（Docker）＋シード | 共有の開発用プロジェクト | 運用開始時に新しく作る本番用プロジェクト |
| アプリ | `npm run dev:local` | 今の Vercel プロジェクト（chemstock-seven.vercel.app） | 別の Vercel プロジェクト |
| デプロイ元 | 手元の作業ブランチ | `dxproject-2026` | `main` |
| データ | シードの合成データ | テスト用アカウントと合成データだけ。実名・実在庫は入れない | 確認済みの研究室・アカウント・初期在庫 |
| 使う人 | 開発者 | 開発者、受け入れ確認をする溶媒庫管理者 | 学生・教職員 |

- 今の Vercel プロジェクトは、Vercel 上の名前は Production でも、検証環境として扱います。実データを入れないでください。
- 本番は、溶媒庫管理者と公開の判断をした後（[開発準備・リリース計画](docs/開発準備・リリース計画.html)）に、Vercel・Supabase とも別のプロジェクトとして作ります。本番の環境変数・ドメイン・デプロイ保護を検証環境と混ぜないためです。
- どの環境でも、Web アプリの環境変数に `SUPABASE_SERVICE_ROLE_KEY` を置きません（#98）。
- コードの構成と業務ルールの置き場所は [アーキテクチャ・ディレクトリ設計](docs/アーキテクチャ・ディレクトリ設計.html) を参照してください。

## 実データを表示する

`.env.local` に `NEXT_PUBLIC_SUPABASE_URL` と `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` を設定します。Web アプリは service role key を使いません（#98）。管理用スクリプトで使う `SUPABASE_SERVICE_ROLE_KEY` は、実行するときだけ環境変数で渡し、Web アプリの実行環境（Vercel など）には置かないでください。対応する Supabase Auth ユーザー、`accounts` 行、[DBマイグレーション](supabase/README.md) が必要です。ログイン後、所属研究室の在庫・履歴を読み込みます。全体管理者は研究室を選択できます。

ログインには管理者が事前発行したアカウントID（`accounts.login_id`、例 `yamada_lab`）とパスワードを使います。IDの前後の空白は除き、大小文字は区別します。Auth のメールアドレスはログイン ID から決まります（`id-<SHA-256 の先頭 40 桁>@accounts.chemstock.invalid`、`lib/login-email.mjs`）。サーバーはそのアドレスでログインし、ログインしたセッションで自分の `accounts` 行を読み、ログイン ID が一致することを確かめます。任意の連絡先である `accounts.email` は認証には使いません。アカウントを作るときは、Auth のメールアドレスを必ずこの形にします（`scripts/create_test_accounts.mjs` を参照）。アカウントの作成・回復は管理者が行い、自己登録・メール回復の旧画面はログイン画面へ戻ります。アプリ側の画面変更だけでは、Supabase側のサインアップ設定は変わりません。

### 共有の開発用 Supabase のテストアカウント

ローカル Supabase ではシードがアカウントを作るので、この手順は不要です。新スキーマを適用した共有の開発用 Supabase に対し、`CHEMSTOCK_TEST_SUPABASE_URL` と `SUPABASE_SERVICE_ROLE_KEY` を環境変数で設定して `npm run test-accounts:create` を実行します。管理用キーはサーバー内だけで使い、`NEXT_PUBLIC_` 付きの変数には入れません。スクリプトは `テスト研究室` を作成または再利用し、次の3アカウントを作成します。

| 種類 | アカウントID | DBロール | 所属 |
|---|---|---|---|
| 一般ユーザー | `test-lab` | `lab` | テスト研究室 |
| admin | `test-admin` | `global_admin` | なし |
| 管理者（溶媒） | `test-solvent-admin` | `solvent_room_admin` | テスト研究室 |

生成されたパスワードは Git 管理外の `test-accounts.credentials.json` に保存されます。再実行時は既存アカウントの権限を照合し、不一致があれば停止します。ファイルを失った場合はスクリプト管理下のテストユーザーのパスワードを再発行します。メール確認は作成時に済ませるため、テストドメインへのメール配信は不要です。

8つの[DBマイグレーション](supabase/README.md)を順に適用すると、入出庫・履歴の訂正と取消・在庫下限値の変更・利用停止、管理対象の追加・再開をCommand RPCで保存できます。管理者は指定数量の合算倍率・通知、欠品予測、溶媒マスタ・設定を画面で確認でき、全体管理者は法令値と限定設定を監査付きで変更できます。[共有アドレス向けメール通知](docs/指定数量メール通知設計案.md)の送信機能は初期状態で無効です。実Supabase環境へのマイグレーション適用とAuth・Data APIでの通し確認は未実施です。残りの工程は [実装タスク一覧](docs/実装タスク一覧.html) を参照してください。

### 既存アカウントの Auth のメールアドレスを移す（#98）

#98 より前に作ったアカウントは、Auth のメールアドレスが旧形式のままだとログインできません。アプリを更新する前に、管理者が次の順で移します。

1. 対象の Supabase の URL と service role key を環境変数で渡し、確認だけを行う: `CHEMSTOCK_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run auth-emails:migrate`
   - 移すアカウントの UUID と件数、問題（同じ UUID の Auth ユーザーがない、など）が出ます。問題があれば何も変えずに止まります
2. 問題がなければ `-- --apply` を付けて実行する。変更前のメールアドレスは `auth-emails.backup.<日時>.json`（所有者だけが読める・Git 管理外）に保存されます
3. アプリを更新し、全ロールでログインできることを確かめる
4. Vercel の Project Settings → Environment Variables から `SUPABASE_SERVICE_ROLE_KEY` を削除し、再デプロイする。鍵が漏れた可能性があれば、Supabase の API Keys で鍵を作り直す

ローカル Supabase では `npm run verify:auth-migration` で、この移行を旧形式のデータに対して確かめられます（CI でも流しています）。

`supabase/setup.sql` は旧デモ向けであり、上記の基礎マイグレーションを適用するDBへ投入しません。詳細は [supabase/README.md](supabase/README.md) を参照してください。

## リポジトリに置くもの

- アプリのコード・マイグレーション・検証スクリプトと、`docs/` の設計文書を置く。
- 発表資料（pptx・スライド画像）や調査の中間ファイルは置かない（`/outputs/` は `.gitignore` 済み）。チームの共有ドライブに置く。
- ドメイン知識のスキルの正は `.claude/skills/chemstock-domain-knowledge/`。`.agents/skills/` の同名スキルは、そこを指す案内だけにしている。スキル評価の作業用出力（`*-workspace/`）は追跡しない。
- `docs/` の Office 文書は、チームの元の要件書（`DXプロジェクト_要件定義_非機能要件.docx`・`DXプロジェクト_機能要件一覧.xlsx`）だけを置く。

## 画面のコードの置き場所

画面は URL ごとに 1 つのページと 1 つの部品に分けてある（#58）。

- `app/(app)/`: ログイン後の画面のページ（`page.tsx`）。ページは URL のパラメータを受け取り、`components/screens/` の部品を描画するだけにする
  - `app/(app)/layout.tsx`: 全画面に共通の外枠（下部タブ・同期の表示・読み込み中・読み込み失敗）と、登録・使用の下書き（`DraftProvider`）
  - `app/(app)/manage/admin/layout.tsx`: 管理者画面の権限の確認
- `components/screens/`: 画面ごとの部品（例: `inventory-list-screen.tsx` が `/inventory`）
- `components/chemstock/`: 画面をまたいで使う部品（見出し・カード・ボタン、ダイアログ、研究室の選択など）と hook（`useScope`・`useCommand`・`useDraft`・`useNow`）
- `components/chemstock-provider.tsx`: Supabase から読み込んだデータと、保存の処理（RPC）
- `lib/chemstock-ui.ts`: 画面で共通に使う型・判定・書式
- `app/chemstock.css`: アプリ画面のスタイル（`cs-` クラスとデザイントークン）

新しい画面は、`components/screens/` に部品を作り、`app/(app)/` のページから描画する。画面の行き来は [画面遷移図](docs/画面遷移図.md) を参照。

## 検証（CI と同じ内容）

`dxproject-2026`・`main` への PR と `dxproject-2026` への push で、GitHub Actions（`.github/workflows/ci.yml`）が次の 2 つのジョブを実行します（#53）。

| ジョブ | 実行するもの |
| --- | --- |
| lint・型チェック・単体テスト・build | `npm run lint`、`npm run typecheck`、`npm test`、`npm run build` |
| DB・Node の検証スクリプト | `npm run verify:db`（一時 PostgreSQL でスキーマ・在庫操作の RPC・旧版からの移行）、`npm run db:types:check`（DB の型定義が最新か）、`npm run verify:node`（ログイン・メール worker・GAS の模擬送信） |

手元では同じコマンドをそのまま実行できます（Node.js 22.18 以降、Python 3、`initdb`・`pg_ctl`・`psql` が必要。PostgreSQL の場所は `PG_BIN_DIR` で指定できます）。

```bash
npm ci
npm run lint && npm run typecheck && npm test && npm run build
npm run verify:db && npm run verify:node
```

- DB の型定義（`lib/database.types.ts`）は、マイグレーションから生成したファイルです（#55）。マイグレーションを変えたら `npm run db:types` で作り直してコミットします。一時 PostgreSQL にマイグレーションを適用し、Supabase CLI（3.5.0）の `supabase gen types` で生成します（Docker・接続先の Supabase は不要）。CI は `npm run db:types:check` で、ファイルが古くなっていないかを確かめます。生成では表せない点（null を受け取る RPC の引数など）は `lib/database.ts` で上書きし、画面とサーバーはそちらを使います。
- Node.js のバージョンは `package.json` の `engines`（`24.x`）で指定しています。Vercel もこの指定でビルドします。
- 単体テスト（`tests/*.test.mjs`）は、数量の換算・入力の検証・量と倍率の表示など、画面の純粋なロジックを `node:test` で確かめます。`lib/chemstock-ui.ts` を Node の型除去で直接読み込みます。
- `dxproject-2026` はブランチ保護で、CI の 2 つのジョブが成功しないと PR をマージできません。
- CI が失敗したら、ログの失敗したステップを手元で同じコマンドで再現して直し、同じブランチに push します（force push はしない）。

## ローカル検証

変更した機能に合わせて、既存の検証スクリプトをまとめて実行できます。

```bash
python3 scripts/verify.py auth
python3 scripts/verify.py inventory
python3 scripts/verify.py mail
```

| 対象 | 検証内容 |
| --- | --- |
| `auth` | 共有アカウントIDでのログイン、Supabase SDKとの接続処理、ログインアクションを合成データで確認 |
| `inventory` | 一時PostgreSQLでスキーマ、在庫操作のRPC、認可、監査を確認 |
| `mail` | メールworkerとGoogle Apps Scriptの模擬送信を確認 |

`auth` はNode.jsと `npm ci` で入る依存パッケージが必要です。`mail` にはNode.jsが必要です。
`inventory` には `initdb`、`pg_ctl`、`psql` が必要です。必要に応じて `PG_BIN_DIR` で場所を指定できます。
各コマンドの結果を表示します。失敗や依存コマンドの不足で未実行になった検証がある場合、終了コードは非ゼロになります。

出庫データ収集の検証スクリプトが揃っているブランチでは、
`python3 scripts/verify.py usage` でTypeScript側とDB側を検証できます。TypeScriptを直接読み込む検証（`usage` や認証のリダイレクト・セッションなど）には Node.js 22.18 以降が必要です。

`python3 scripts/verify.py auth --dry-run` で実行予定のコマンドを表示できます。
`python3 scripts/verify.py --changed --dry-run` は、ステージ済み・未ステージの差分と未追跡ファイルから候補を表示します。
「要確認」が出た場合は、変更内容から実行する検証を判断してください。
