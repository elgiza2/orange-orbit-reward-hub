<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Orange project rules

- All Orange data lives in `orange_*` tables/functions in a Supabase project shared with other bots; never read or change non-`orange_` tables. Why: other bots use the same database.
- Orange tables are server-only (RLS on, no policies, service_role grants; functions revoked from anon/authenticated). Why: the mini app authenticates with Telegram initData, not Supabase Auth.
- The mini app talks to one endpoint, `/api/public/orange/app`, which verifies Telegram initData (HMAC with the bot token) on every call. Why: the frontend is also served from Vercel, cross-origin.
- Balance-changing logic (mining, ads, tasks, games, gifts, withdrawals, payments) lives in `orange_*` plpgsql functions with row locks. Why: atomic, no double-claims.
- Frontend, bot webhook, tick and API are hosted on Lovable; shared config supplies all Telegram app URLs. Why: keep links aligned with the active deployment.
- Scheduled pushes/news/gifts run via `/api/public/orange/tick` (idempotent, time-gated), triggered by Vercel Cron through `/api/public/orange/relay` and lazily by bot traffic. Why: user-managed Supabase can't host managed HTTP cron.
- Images used by the app are bundled from `src/assets` or `public/`, not lovable-assets pointers. Why: `/__l5e` asset URLs don't resolve on Vercel.
- Mining constants exist in both SQL (`orange_base_rate`, `orange_session_hours`) and `MINING` in config.ts; change both together.
- Wallet confirmation is scoped to user and withdrawal address, unlocked only by matched on-chain payments through orange_confirm_payment. Why: clients must not bypass or reuse confirmation for a different address.
