# LIVE TRACKER 外部監視（Cloudflare Workers）
GitHub Actions の cron は遅延・欠落することがある。独立した10分間隔の起動監視を追加するための任意の運用設定。GitHub だけの既存運用も維持する。

## 初回だけ管理者が行う設定
1. Cloudflare アカウントにログインする（利用プラン・料金は確認する）。
2. GitHub の fine-grained personal access token を対象リポジトリ takezion62-hash/asia-on-tour のみに限定し、Actions: Read and write を付与する。必要最小限の権限と有効期限を設定する。トークンはチャット・Git・公開コードに貼らない。
3. main へこの変更がマージされた後、リポジトリをPCに取得し、ターミナルで以下を実行する。
```bash
cd ops/live-watchdog
npx wrangler login
npx wrangler deploy
npx wrangler secret put GITHUB_ACTIONS_TOKEN
```
最後のコマンドの入力欄にトークンを入れる。Cloudflare の Cron Triggers で */10 * * * * が有効か確認する。
4. Worker のログで AOT_LIVE_WATCHDOG dispatched / not-due / already-triggered を確認し、GitHub の LIVE workflow が workflow_dispatch で実行されることを確認する。トークン期限切れはログでHTTPエラーになる。

## 安全性
- Workerは公開されたスケジュールと暫定スナップショットを確認し、既存のmainのLIVE workflowを起動するだけ。Osirionには接続せず、順位・賞金・戦績を変更しない。公開HTTPトリガーなし。
- 取得上限48回/24時間、1実行12回、最大5ページ、共有キュー、429停止、終了後取得停止は既存のLIVE collectorが最終判定する。Workerは予備判定のみ。重複起動や通信遅延が起こり得るが共有キューとcollectorのdue判定でAPI取得の重複を抑える。
- 10分間隔は監視の設定値であり、順位表更新時刻を保証しない。GitHub側の実行待ち、API制限、提供元停止は残る。
- 無効化はCloudflare側のCron Triggerを削除し、不要になったトークンを失効させる。GitHubの従来運用は残る。

参照: https://developers.cloudflare.com/workers/configuration/cron-triggers/
https://developers.cloudflare.com/workers/configuration/secrets/
https://docs.github.com/en/rest/actions/workflows?apiVersion=2022-11-28
