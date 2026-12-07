# Trade Skill / TGX BOT — PRD

Hindi/Hinglish crypto trading + MLM platform. React (Tailwind/Shadcn/Lucide/Sonner) frontend + FastAPI/MongoDB backend. Monolith: `/app/backend/server.py`. Admin UI: `/app/frontend/src/pages/AdminPanel.jsx`.

## Ranks & Activation economics
- Backend ranks LEVEL1–LEVEL10; frontend shows V1–V10.
- Bot activation fee $50. Direct/difference pot $26.36.
- Direct income by rank: V1 $8, V2 $9, V3 $12, V4 $15, V5 $18, V6 $20, V7 $22, V8 $23, V9 $24, V10 $26.36.
- Immediate sponsor → `direct_bonus` (rank amount). Higher strictly-higher-rank active uplines → `activation_difference` (shown as "Bot Difference"). 
- **Support income (2026-06 redesign)**: pool = 10% of direct pot ($2.636). Distributed SHIFTED UP one rank from the direct pot — base's direct sponsor gets NO support; the first upline above base (rank base+1) gets `support_base` = 10%×base_income (e.g. V2 gets $0.80); the remaining 10%×`remaining` is split equally over `(slots_total-1)` rank slots (e.g. V3–V10 get ~$0.23 each = $1.836÷8), cascaded up by rank exactly like bot difference. Top unclaimed slots → company reserve. Verified full/partial chains.
- Unclaimed higher-rank difference amounts & top support slots → company reserve (NOT redistributed). Same-rank/inactive uplines don't claim.

## Implemented
- **2026-12-07: Total Portfolio P&L (SBM modal)** — combined headline = base calls P&L + all sub-bins P&L (basePortion + subPnlTotal), shown above the Main Position / Sub-Bins breakdown. Frontend-only (Trades.jsx). Verified: combined = exact sum of the two parts. Also removed dead `SBM_START=5`. QA this session (demo engine): SBM independent TP+callback, ceiling-retire + rebuy-guard, deepest-first→base-last recovery all PASS; guards confirm base never sells < base_avg and no sub sells < its own entry; average is dollar-weighted.
- **PENDING decision (asked, awaiting user)**: Reconciliation Panel (Gross / Binance fee / Platform fee / Net Realized / Floating). Blocker to resolve: Binance commission is netted in `_parse_fill` but NOT stored per-trade, so historical fee is not recoverable — need user choice (real-going-forward vs 0.1% estimate vs both) + breakdown level (per-cycle vs per-bot vs account).

## Implemented
- **2026-06: New bot default settings updated** — naye bots/coins ab in defaults ke saath pre-fill hote hain: first_buy=$10, margin_call_limit=5, whole_take_profit_ratio=1.25%, whole_take_profit_callback=0.25%, buy_in_callback=0.25%, sub_take_profit_callback=0.25%, DEFAULT_MARGIN_CONFIG=[25,25,25,25,100]% × 1. Updated BotConfigIn, DEFAULT_BOT_CFG, DEFAULT_MARGIN_CONFIG + TradeSettings fallbacks. GET /bots returns `{**DEFAULT_BOT_CFG,...}` so new coins pre-fill; existing bots keep stored values (user customises via UI). Verified via get_bot('SOLUSDT').
- **2026-06: DCA buy callback default 0.25%** — buy (margin-call/DCA) pehle se trailing recovery par fire hota hai (price trough track → `buy_in_callback`% upar bounce par buy, "upar wali candle"). Default 1.0%→**0.25%** (BotCfg, DEFAULT_BOT_CFG, bot_tick fallback, _get_margin_rule fallback, TradeSettings fallback). Naye bots auto; purane bots UI "Buy in callback" se set karein. Margin drop% (DCA trigger) alag setting hai — ye sirf up-bounce confirm ke liye.
- **2026-06: "Activated" status bug (exchange bind ≠ bot active)** — binding an exchange wrongly set `user.activated=True` (lines ~696 binance, ~784 kucoin), so admin panel + referral showed users as Active before bot activation. Fix: removed `activated:True` from both bind handlers (kucoin keeps `active_exchange`). One-time startup reconcile (`activated_reconcile_v1` flag in `app_meta`) resets `user.activated` to match `bot_wallets.activated` — ran in preview: reset=23, 0 mismatches. Admin list badge now uses authoritative `u.bot_activated`. Verified.
- **2026-06: Withdraw modal overflow fix** — Get OTP ke baad OTP boxes + password + submit card se bahar nikal ke cut-off ho rahe the (chhote screens pe). Root cause: `WithdrawModal.jsx` me parent AND card dono `overflow-y-auto` (double scroll) + `max-h-[85vh]` + `my-4`. Fix: parent se scroll hataya (single scroll container), card `max-h-[88vh] overflow-y-auto`. Screenshot-verified with OTP boxes visible — sab content card ke andar, submit reachable.
- **2026-06: Bonanza reward in Asset history** — `bonanza` kind `bot_transactions` me log hota tha par `Wallet.jsx` KIND_META me nahi tha → Asset history se filter ho jaata tha. Added `bonanza: "Bonanza Reward"` (IconGift). Screenshot-verified (row renders).
- **2026-06: Direct referral card shows downline count** — har direct referral card (`Referral.jsx`) me joining date ke neeche "Total Team: N" add — N = us direct member ke neeche ka poora team (sabhi levels). Data backend `/referral` ke `team.team_size` se (already BFS se compute hota tha). Screenshot-verified.
- **2026-06: Register "Select Your Leg" removed + auto-leg** — leg field (Left/Right) UI hata diya (`Register.jsx`); backend ab leg auto-assign karta hai — sponsor ke directs ke hisaab se alternate (even→left, odd→right), no sponsor→left. `leg` backend me placement ke liye use nahi hota, sirf store hota hai.
- **2026-06: Popups Hindi→English** — Deposit popup ("Credited to your wallet!"), Rank-achieved popup ("Congratulations! You've met all the conditions."), aur exchange-switch warning (BindAPI + ExchangeList: "disconnect X first to add a new exchange") English me.
- **2026-06: Connect-exchange prompt UI** — Trade screen (`Trades.jsx`) ab ek amber banner dikhata hai "Connect an exchange to start trading" jab koi exchange bind nahi (tap → /bind-api). `TradeSettings.jsx` ka Start button "Connect Exchange to Start" me badal jaata hai + warning banner, aur tap karne par /bind-api le jaata hai. `connected = !!(binance.mode || kucoin.mode)` (backend `_has_connected_exchange` se consistent). Screenshot-verified.
- **2026-06: No trade until an exchange is connected** — bot engine was placing demo trades even when the user never bound any exchange. Added `_has_connected_exchange(uid)` (true if `binance_keys` or `kucoin_keys` record exists). Guards: `start_bot` → 400 "connect an exchange first"; `_bot_tick` → auto-sets bot to `idle` (`stop_reason=no_exchange`), no trade; manual `/average` → 400. Demo-mode binding counts as connected. Verified: no-exchange user blocked + 0 trades; demo-bound user trades normally.
- **2026-06: Asset history missing Bot Difference** — `Wallet.jsx` filters history by `KIND_META[h.kind]`; `activation_difference` was absent → those rows dropped. Added `activation_difference: "Bot Difference"` (IconCoinStack, matches Revenue). `support_income` already present. `trade_commission` (user's own trading profit) stays excluded by design. Frontend compiles clean.
- Activation payout labeling: direct vs bot-difference vs support. (tested)
- Fixed V1 getting $16.16 instead of $8 — unclaimed slots now go to reserve. (tested)
- Admin hidden balance adjust `POST /admin/adjust`: changes bot wallet, no `bot_transactions` row (hidden from user history), writes `admin_adjustments` audit, blocks overdraft. (tested)
- Admin FREE bot activation `POST /admin/users/{uid}/activate-bot`: sets `bot_wallets.activated`, `users.activated`, `activated_by_admin=True`; NO reward/pool/distribution; user counts as active member + valid upline; future downline activations pay normally. (backend tested)
- **2026-06: Fixed Admin Panel "Activate Bot" button doing nothing** — root cause: `window.confirm()` suppressed inside Android WebView wrapper. Replaced with custom in-app confirm modal (`admin-activate-modal`/`-confirm`/`-cancel`), matching other admin actions. Compiles clean.
- **2026-06: Revenue/Wallet label cleanup** — Pool page `LEVEL n` → `Vn` (V2–V10); Revenue global tabs `Global Level-0X` → `Vn`; Wallet royalty rows → `Vn`; Wallet/Asset history date → `DD/MM/YYYY`. Pool rank cells now deep-link to Revenue history (`/revenue?tab=global_X`, read via `useSearchParams`).
- **2026-06: Bonanza income tab** — Since V1 has no royalty pool, the V1 Revenue tab is replaced by a **Bonanza** card (IconGift). Revenue global tabs now Bonanza + V2–V10. Backend `/revenue/income` now includes `bonanza` kind → category `bonanza`. Verified in preview.
- **2026-06: Revenue tab labels `Global-:V2`…`Global-:V10`** — bare V2–V10 prefixed with `Global-:`. Bonanza unchanged. (frontend)
- **2026-06: Faster deposit crediting (target 10–15s)** — backend `EVENT_SCAN_INTERVAL` 3s→2s; frontend DepositCelebration poll 10s→3s; on a fresh deposit alert a `window` `tgx:deposit` event is dispatched → Asset (`Wallet.jsx`) and `BotHub.jsx` reload balance instantly. Backend restarted clean, frontend hot-reloaded.
- **2026-06: CRITICAL deposit-speed root cause + 100k-wallet scalability** —
  - ROOT CAUSE of 40s deposits: `deposit_event_loop()` (fast primary detector) was **never launched** at startup — only the 30s balance-diff backup poller ran, which got slower as users grew. Fixed: `_event_task = asyncio.create_task(deposit_event_loop())` added to startup + shutdown cancel.
  - SCALABILITY: rewrote `chain_wallet.get_usdt_transfers_to` to fetch ALL USDT Transfer logs for a block range (topic=signature only) and filter `to` **locally** against an in-memory address index — RPC cost = f(blocks), independent of wallet count. Verified ~0.14s/scan whether 100 or 100k wallets.
  - In-memory `_addr_index` (addr→uid) refreshed every `ADDR_INDEX_REFRESH`=30s (no 100k-doc query per 2s scan).
  - Persisted block cursor in `scan_state` collection (`_get/_set_scan_cursor`) + `MAX_SCAN_CATCHUP`=500 cap → restarts/downtime never miss deposits.
  - Backup `deposit_watcher_loop` converted from all-wallet `balanceOf` (infeasible at 100k) to a wallet-count-independent DEEP log re-scan of last `DEEP_RESCAN_BLOCKS`=200 blocks every `DEEP_RESCAN_INTERVAL`=60s. Idempotent via atomic CAS.
  - `GETLOGS_CHUNK` 30→10 (keeps unfiltered-log responses under RPC limits). RPC HTTP timeout 5s→4s.
  - Net effect: deposit credited ~2–5s after on-chain confirm + ≤3s frontend poll ≈ under ~8–10s, SAME speed at 100 or 100k wallets. Verified: event loop advances cursor every 2s on BSC+Polygon; local-filter scan timing measured against live RPCs.
## Deployment (user-operated, VPS /opt/tradeskill, backend tradeskill-backend port 8021)
After Save-to-GitHub:
```
cd /opt/tradeskill && git pull && cd frontend && PATH="/usr/bin:$PATH" yarn build && sudo systemctl restart tradeskill-backend && sudo systemctl reload nginx
```

## Pending P0 (financial concurrency — NOT done)
1. Withdrawal: atomic balance decrement + one-time atomic OTP consumption.
2. Activation: atomic activation-state transition before MLM distribution (prevent duplicate concurrent distribution).
3. P2P: atomic conditional sender decrement (prevent concurrent overspend).

## Backlog
- "Admin Activated" badge in user list.
- Admin audit tab (manual +/- funds + free activations log).
- Bulk free activate.

## 2026-06 — Bot defaults migration (bot_defaults_refresh_v1)
- Root cause of "new coin shows old settings on production": existing bot rows were saved while OLD defaults were active (first_buy 20 / tp_ratio 1.5 / tp_cb 0.3 / buy_cb 1 / sub_cb 0.5 / margin 2-3-4-6-10 x2). GET /bots returns saved row over defaults, so stale rows kept showing old values even after deploy.
- Fix: one-time startup migration (server.py startup, gated by app_meta _id "bot_defaults_refresh_v1") rewrites stale old-default rows to NEW defaults. Filter matches first_buy_amount=20 AND whole_take_profit_ratio=1.5 AND buy_in_callback=1, status != running, and no open position (position_qty 0/None/absent). Running bots, open positions, and genuine custom configs are preserved.
- Verified on preview: fresh coins already serve new defaults; migration filter matched only the stale stopped row in a synthetic test.
- Deploy to apply on production: cd /opt/tradeskill && git pull && cd frontend && PATH="/usr/bin:$PATH" yarn build && sudo systemctl restart tradeskill-backend && sudo systemctl reload nginx  (the backend RESTART runs the migration once).

## 2026-06 — Profile page redesign (same-to-same with reference)
- Rebuilt /app/frontend/src/pages/Profile.jsx to match user's reference design.
- Header: back arrow, centered TradeSkill logo (TS_LOGO img + Trade/Skill text), Headphones + Settings icons (both -> /guide).
- Blue gradient identity card: circular avatar + camera button (local photo upload via FileReader -> localStorage key ts_avatar_{uid}), green "Verified" pill, "Hi, {name}" + verified badge, email, Joined date, UID with copy-to-clipboard, country with 🇮🇳 flag.
- Menu rows (icon + label + chevron): Current Rank->/rank, Referral->/referral, Security Centre->/guide, Social Media->/social-bonus, Help Center->/guide, API Management->/bind-api. Admin sees Withdrawals Admin row. Logout at bottom.
- Verified visually via screenshot (admin login). Theme-aware via CSS vars; blue card constant.

## 2026-06 — LBank exchange integration (3rd connectable exchange)
- Added LBank spot exchange alongside Binance + KuCoin (one-exchange-per-account rule enforced across all three).
- Backend (server.py):
  - LBankClient (httpx async, HmacSHA256 signing: MD5(sorted params).upper() -> HMAC-SHA256(secret) hex; echostr via pysecrets.token_hex(18); IPv4-forced transport for IP whitelist). Methods: user_info/free_balance/accuracy/market_buy_quote(price=quote spend)/market_sell_base(amount=base qty)/order_info/execution/ticker. Symbol map _lbank_symbol: BTCUSDT->btc_usdt.
  - Endpoints: POST/GET/DELETE /api/lbank/bind (demo+real, real validates keys via user_info, 10022/10025 -> IP-whitelist error). active_exchange set to lbank.
  - get_user_lbank(); _has_connected_exchange() now includes lbank_keys; _execute_trade routes bot.exchange=="lbank" -> _execute_lbank_real (mirrors KuCoin: buy by quote, sell clamped to free balance + accuracy floor, avg from cummulativeQuoteQty/executedQty).
  - Storage: db.lbank_keys (api_key_enc/api_secret_enc Fernet). Env override: LBANK_BASE_URL (default https://api.lbank.info).
- Frontend: BindAPI.jsx EX.lbank entry (no passphrase) + generalized multi-"others" one-exchange blocking; ExchangeList.jsx SUPPORTED adds lbank + lbankBind state/activeId/connectedId.
- Verified on preview: bind/get/delete + both-direction one-exchange blocking via curl; signing fixture; LBank bind page + exchange-list "Bind" badge via screenshot.
- NOT testable in preview: live LBank order execution (needs user's real LBank key with this server IP whitelisted). User must bind real keys on production + whitelist the production server egress IP.

## 2026-06 — BindAPI page premium dark redesign
- Rewrote /app/frontend/src/pages/BindAPI.jsx to a hardcoded dark/glowing-blue premium theme matching user's mockup (applies to all exchanges: binance/kucoin/lbank).
- Sections: custom dark header (back + TradeSkill logo + headphones/settings), glowing Server IP whitelist card (Copy button + big mono IP), Trading Mode as two big selectable cards (DEMO/REAL, radio selectors, glowing blue when selected; 3rd mode col-span-2 for Binance testnet), contextual note/red live-trading warning banner, API Credentials card with icon inputs + eye toggles (key/secret/passphrase), glowing "Save API Settings" button.
- All prior logic preserved: load/bind/unbind, one-exchange-per-account block (multi-other), real-mode confirm modal (restyled dark), passphrase for KuCoin.
- Verified via screenshots on lbank (REAL + red banner) and kucoin (passphrase field + save button).

## 2026-06 — LBank API trading shutdown finding + OTP email (spam) fix
- LBank 10008 "currency pair nonsupport" on real orders: ROOT CAUSE = LBank discontinued public/retail API trading from Oct 2025 (now institutional-only). Confirmed via 2 independent web searches. Our code (symbol sol_usdt, /v2/supplement + legacy fallback, buy_market price=quote) matches docs exactly — not a code bug. Balance read still works (read endpoints partly open). 10008 hint message rewritten (English) to guide users to Binance/KuCoin for live bots.
  - Added diagnostic: LBankClient.raw_private() (returns full raw LBank JSON w/o raising) + GET /api/lbank/diagnose?place=&amount=&symbol= (checks currencyPairs listing + user_info + optionally attempts real $5 buy, returns LBank's exact raw response). Frontend: BindAPI.jsx LBank-only "LBank Connection Test" card (Check Connection / Test Real $5 Order buttons, shows raw JSON) — data-testid lbank-diagnose-card/check/order/result.
  - PENDING user decision: remove LBank entirely vs keep as "balance-view only". Awaiting user's diagnostic screenshot.
- OTP emails landing in SPAM + not in Resend logs: ROOT CAUSE = EMAIL_OTP_MODE="smtp" sends via Gmail SMTP (smtp.gmail.com, From a @gmail.com addr), NOT Resend. Fixed _send_otp_email: now ALWAYS sends via Resend whenever RESEND_API_KEY env present (regardless of smtp/resend mode), added reply_to + error logging. Verified in preview: signup-otp/send -> {"ok":true,"mode":"resend"} to delivered@resend.dev (Resend accepted, no errors).
  - .env is GITIGNORED (not tracked) — production VPS has its own backend/.env. Code fix deploys via git, but PRODUCTION backend/.env MUST contain RESEND_API_KEY + RESEND_FROM (Trade Skill <no-reply@tradeskill.in>) for Resend path to activate. User action needed on VPS.

## 2026-10 — Level (L{n}) shown in Bot Difference & Support income + Register login link
- Bot Difference Income & Support Income transaction notes now append "· L{level}" (genealogy depth, L1=direct) like Trading Commission's "Differential x% from Y · SYM · L{n}". Done in activation payout (server.py ~4286 chain build stores anc['_glevel']=hops+1; notes at base_note, bot-difference upline, support_income upline). Only NEW income gets level; old records unchanged. Frontend needs no change (renders note verbatim).
- Register.jsx: added "Already have an account? Login" card below Create Account button (data-testid signup-goto-login) → nav('/login'). Verified via screenshot.

## 2026-10 — Bot difference & support income: removed 50-level depth cap (now UNLIMITED)
- Activation income chain-build loop (server.py ~4277) had `hops < 50` cap. Removed → now `while cur_id and cur_id not in seen:` (cycle-guarded only), matching trading commission's unlimited-depth differential. Bot difference + support income now flow rank-to-rank with NO fixed depth limit; stop only when an equal/higher rank appears below (natural differential rule) or at rank ceiling LEVEL 10. Confirmed via code trace that logic already matched user's rank-to-rank expectation; only the depth cap was the limit.

## 2026-10 — Level shown on ALL income (retroactive backfill)
- Asset/wallet screen uses GET /bot-wallet/transactions → renders txn.note verbatim (Wallet.jsx L504). Level now shows as "· L{n}" in note for bot_difference/support/direct income.
- NEW records: level baked into note at activation payout (done earlier).
- OLD records: one-time startup migration income_level_backfill_v1 (app_meta guarded, idempotent, skips notes already matching `· L\d+`). Matches from_user_id via rewards collection (user_id+note+amount), then _genealogy_level(recipient,from_user) walks sponsor line up (direct child=L1). Social follow rewards correctly get no level (no from_user_id). Verified preview: 5 records updated, e.g. "Support income ... · L2", "Direct bonus · Test Grand activated · L1". Runs on prod DB automatically on deploy/restart.
- Added helper _genealogy_level() near _rank_level_of() (server.py ~3892).

## 2026-10 — BUGFIX: Support income blocked when immediate upline rank <= base rank
- Bug: in activation payout (server.py ~4337), support income payment was nested INSIDE the bot-difference `if up_level > highest:` rank gate. When the base's immediate activated upline had equal/lower rank (e.g. both LEVEL 1), the gate failed (1>1 false) and the upline got ZERO support income — but per design (SUPPORT_INCOME_PCT comment "10% of direct bonus to sponsor's immediate upline") they must always get support_base.
- Fix: moved support computation OUT of the rank gate; first activated upline ALWAYS receives support_base (10% of base direct income) regardless of rank; extra support slots still cascade by rank. Loop condition now `(first_upline or highest<10 or s_highest<10)`.
- Verified via simulation with real constants: A=V1($8 direct), upline V1 → support $0.80 ✓; upline V3 → bot_diff $4.08 + support $1.03 ✓.
- PAST missed support income NOT auto-recovered (went to company reserve). Optional safe recovery migration offered to user (skip already-paid, credit only missing) — pending user go-ahead.

## 2026-10 — Register: show sponsor name under referral code
- Backend: public GET /api/auth/sponsor?code= → {found, name, uid} (resolves referral_code or uid). server.py before /auth/register.
- Frontend Register.jsx: useEffect on form.referral_code (immediate async + cancelled flag; NO setTimeout — dev StrictMode cleared the timeout) fetches sponsor; renders "✓ Sponsor: {name}" green semibold (#059669 + emerald check) below referral field (data-testid signup-sponsor-name), or "Referral code not found" (signup-sponsor-invalid). Verified via screenshot (Sponsor: Test User). Dev-mode first-load timing can lag a few sec; production build instant.

## 2026-10 — Admin "Login as this User" (impersonation)
- Backend: POST /api/admin/users/{user_id}/impersonate (require_admin / wallet_admin only). Accepts uid OR id. Mints a normal user access token via create_access_token, logs to impersonation_log collection (admin_id, target). Rejects impersonating another admin. Returns {token, user:{uid,name,email}}.
- get_current_user already prefers Authorization Bearer over cookie → impersonation works by swapping localStorage tgx_token (admin cookie untouched).
- Frontend: AdminPanel.jsx user-detail → "Login as this User" button (data-testid admin-login-as-user) → confirm → saves tgx_prev_token, sets tgx_token=impersonation token + tgx_impersonating={uid,name}, hard-redirect to '/'. New component ImpersonationBanner.jsx in AppShell shows amber sticky banner "Admin view: {name} ({uid})" + "Exit to Admin" (data-testid impersonation-banner / impersonation-exit-btn) → restores admin token, redirects to /admin.
- Verified via curl: admin→impersonate returns token; token /auth/me = target user (role user); impersonation token BLOCKED from admin endpoints (403); non-wallet_admin token rejected. Frontend compiles clean.

## 2026-10 — Telegram one-account-one-claim + Hindi→English sweep + Join Channel button
- BUG FIX: same Telegram account claiming social bonus from multiple app accounts. claim_social (platform==telegram) now checks db.social_bonus for any OTHER user_id with same telegram.tg_user_id AND claims.telegram.claimed==True → rejects "already claimed on another account". server.py ~5791.
- Telegram verify: clearer error when bot can't read members (not admin) vs genuinely not joined. Bot MUST be channel admin for getChatMember.
- Telegram bot /start reply: now includes inline "📢 Join Channel" button (url from TELEGRAM_CHANNEL). English.
- Hindi→English across UI: SocialBonus (all text/toasts), WithdrawModal success popup, Trades/TradeSettings connect prompts, ExchangeList coming-soon, ForgotPassword toasts, AdminPanel (adjust/auto-withdraw/backup/free-activate), AdminWithdrawals, backend insufficient-balance + social coming-soon messages. No visible Hindi remains (only code comments).
- VPS .env needs TELEGRAM_BOT_TOKEN + TELEGRAM_CHANNEL=@tradeskill_in; webhook setWebhook to /api/telegram/webhook/hubx-tg-hook; bot must be channel admin.

## 2026-06 — One-Shot default + permanent, Open-position-double OFF by default
- Request: One-Shot mode default & permanent (bot works in it right after settings save; no need to re-toggle on Trade screen). Open-position-double always OFF by default.
- Backend server.py: BotConfigIn defaults trade_method="One-Shot", open_position_double=False. DEFAULT_BOT_CFG trade_method="One-Shot", trade_mode="oneshot", open_position_double=False.
- PERMANENCE FIX: manual-sell (~1789) and take-profit monitor (~3038) One-Shot completion previously reset trade_mode/method back to Cycle — now keep oneshot/One-Shot so it survives restart.
- One-time startup migration "oneshot_default_v1" (db.migrations guard): update_many all bots → trade_method One-Shot, trade_mode oneshot, open_position_double False. Applied to 67 existing bots (cycle_method=0, double_on=0, oneshot_mode=67).
- Verified: TradeSettings screen shows One-Shot active + double toggle OFF (screenshot + DB counts).

## 2026-06 — Market Search pill + Binance full-coin search
- Request: style Search bar same size/style as Crypto & Futures pills; blue interactive state on touch; connect search to Binance to find ALL available coins.
- Frontend Market.jsx: added 3rd pill "Search" (data-testid pill-search) matching Crypto/Futures pill size (px-5 py-2 rounded-full). Inactive = surface+blue border+blue text+magnifier; active = solid blue (#2563EB) white text. active:scale-95 touch feedback. Toggles a search input (market-search-input, blue border, X clear) + results list (search-pair-{symbol}) that links to /trade-settings/{symbol}. Debounced 250ms.
- Backend server.py: new GET /api/market/search?q=&limit= searches ALLOWED_SYMBOLS (base asset contains), enriches price/change from cached full 24hr ticker (_all_tickers_cached, 60s TTL), sorts prefix-match-first then volume.
- BUG FIX (app-wide): startup exchangeInfo loader filtered by `"SPOT" in permissions` but Binance moved SPOT to permissionSets/isSpotTradingAllowed → ALLOWED_SYMBOLS was stuck at ~50 fallback. Now uses isSpotTradingAllowed OR permissions OR permissionSets → 518 tradable USDT pairs loaded. Whole app (market/search) now covers all coins.
- Verified: curl search (btc/pep/sol/do) + screenshot (SOL/SOLV/BNSOL/RESOLV results, blue active pill).

## 2026-06 — Sub-Beam Mode (SBM) badge + detailed card
- Request: show 'SBM' badge on active (Live/running) trades when sub-beam mode is active; replace SBM "Coming soon" with a real card detailing active sub-positions, their count, and target parameters; label safety orders under "Sub-Beam Mode".
- Frontend Trades.jsx (frontend-only, reuses GET /api/bots/{symbol}):
  - BotRow: SBM active = hasPos && margin_call_count>0. Badge `⬟ SBM {count}` (gradient) next to {sym}/USDT (data-testid bot-sbm-badge-{symbol}). SBM action button now opens SBMModal (was toast "Coming soon"); highlighted gradient when active, shows count.
  - New SBMModal component: fetches /bots/{symbol} (returns dca_ladder, sub_position_tps, margin_call_count/limit, avg_price, position_qty/amount, margin_call_trigger_price). Shows Active Sub-Positions count (X/Y), averaged-position summary (entry/size/invested/next-safety-buy), and per-level "Sub-Position N" list: FILLED (<=mc_count, green) vs PENDING, each with TP target %, drop %, amount, trigger price. testids: sbm-modal, sbm-active-count, sbm-levels, sbm-level-{n}, sbm-close, sbm-done.
- Verified via seeded NEAR running bot (mc_count=3/5): badge "SBM 3", modal "3 / 5" ACTIVE, 5 level rows (3 FILLED, 2 PENDING with triggers). Test bot + demo key cleaned up after.

## 2026-06 — P2P: recipient UID in history + transaction password required
- Request: in Asset→withdrawal history, show recipient UID next to the P2P address; require transaction password to do P2P.
- Backend server.py bot_wallet_p2p (/api/bot-wallet/p2p): added transaction_password to BotWalletP2PIn. Verifies it same as withdrawals (verify_password vs txn_password_hash; fallback to login password_hash if no txn hash set) → 401 "Incorrect transaction password"/"Incorrect password". Sender's p2p_sent note now appends "· UID {uid}" (address mode: looks up recipient user by bot_wallets.user_id; email mode: uses recipient.uid). Response also returns recipient_uid.
- Frontend BotHub.jsx P2P dialog: new Transaction Password input (data-testid input-p2p-txn-password) bound to existing `password` state (cleared on closeModal); doP2P validates it's entered and sends transaction_password in both email/address payloads.
- Wallet.jsx renders txn note as-is, so UID shows automatically. Verified via curl: no pw→401, wrong pw→401, correct pw→ok+recipient_uid TSK100000, note "P2P → 0xd71578…00cd1c · UID TSK100000"; screenshot shows the password field.
- NOTE: old P2P txns (pre-change) have no UID in note; only new transfers include it.

## 2026-06 — P2P: counter-party full UID on BOTH sides
- Follow-up: show the same full UID on the sender's side too (symmetric). Added sender's full UID to the recipient's p2p_received note (both address + email modes): "P2P ← {sender_email} · UID {sender_uid}". sender_uid = user.uid (get_current_user returns full doc incl uid). Sender note already had recipient UID.
- Verified curl: SENT "P2P → 0xd71578…00cd1c · UID TSK100000", RECEIVED "P2P ← mlm.newbie@tgxbot.com · UID TSK100068".
- Old pre-change txns still lack UID; only new transfers include it on both sides.

## 2026-06 — Admin P2P history page + old-note UID backfill
- Backfill migration p2p_uid_backfill_v1 (startup, guarded): adds counter-party UID to OLD p2p_sent/p2p_received notes that predate the UID change. Resolves address (truncated prefix…suffix regex on bot_wallets.chain_deposit_address), email, or short user-id. Preview: 27/28 updated (1 miss = fake test address). Runs once on production after deploy too.
- Backend GET /api/admin/p2p (require_admin wallet token): lists all p2p_sent txns; batch-resolves sender (by user_id) and recipient (UID parsed from note, fallback email). Returns from_name/from_uid/from_email, to_name/to_uid/to_email, amount, created_at, note.
- Frontend AdminPanel.jsx: new MENU item { id:"p2p", label:"P2P", Icon:ArrowLeftRight } after withdrawals. p2p state + loadSection fetch. New section render (testid admin-p2p): each card shows FROM (name + UID blue), ArrowLeftRight, TO (name + UID green), amount (blue) + time. testids admin-nav-p2p, admin-p2p-row/amount/from-name/from-uid/to-name/to-uid-{i}.
- Verified: curl (minted wallet_admin JWT) returns correct from/to names+UIDs+amount for address & email modes; screenshot shows 17 rows rendering correctly.

## 2026-06 — SBM card: per-sub-position Entry Price / Size / TP Target
- Request: each sub-position card in Sub-Beam Mode must individually show Average Entry Price, Position Size, and Take Profit Target (so each sub-position's working + independent target is clear).
- Backend server.py: new helper _sub_position_breakdown(bot, current_price) returns per-level (1..mc_limit) {level, filled, entry_price, qty, amount_usdt, tp_pct, tp_price, drop_pct}. Reconstructs base/first-buy price from last_buy_price ÷ Π(1-drop_k/100) over filled levels (guards drop>=100 → factor<=0), chains each level's entry via its margin_config drop, size=first_buy*multiplier (engine formula), qty=amount/entry, TP price=entry*(1+tp_pct/100) (tp_pct from sub_position_tps). Uses REAL fills from bot.sub_positions (calls>=SUB_POSITION_START=5: buy_price/qty/amount/tp_price) when present. Added to GET /api/bots/{symbol} as merged["sub_positions_detail"].
- Frontend Trades.jsx SBMModal: renders data.sub_positions_detail; each card = header (number + "Sub-Position N" + FILLED/PENDING) + 3-col grid Avg Entry Price / Position Size (qty + $amount) / TP Target (price + +pct%). testids sbm-entry/size/tp-{level}. Removed old ladder-only row layout.
- Verified: curl breakdown (level3 entry=last_buy 2.31, geometric chain, TP=entry×1.0125) + screenshot (5 cards, filled 1-3 + pending 4-5, all showing entry/size/TP). Seeded NEAR test bot + demo key cleaned up.

## 2026-06 — SBM: visual split of Initial Safety Orders vs Sub-Beam Mode
- Request point 6: show calls 1..(start-1) as "Initial Safety Orders" and calls >=SUB_POSITION_START(5) as "Sub-Beam Mode" with different colors + distinct labels (so user sees which trades are managed separately).
- Backend: _sub_position_breakdown each item now has is_subbeam = level >= SUB_POSITION_START; GET /api/bots/{symbol} also returns sub_position_start.
- Frontend Trades.jsx SBMModal: extracted reusable LevelCard({lv, beam}). Split levels into initialLevels (!is_subbeam) and beamLevels (is_subbeam). Two sections: "INITIAL SAFETY ORDERS" (green/blue, label "Safety Order N") and "SUB-BEAM MODE" (violet #7C3AED, "SUB-BEAM" chip + "managed separately" tag, label "Sub-Position N"). testids sbm-initial-levels, sbm-levels. Footer explains split.
- All other points (badge, overview, per-card entry/size/TP, prev-buy margin, One-Shot default, double OFF) already implemented in prior turns.
- Verified: seeded NEAR mc_limit=7/mc_count=5 → 4 initial + 3 sub-beam cards, screenshot shows correct colors/labels/data. Test data cleaned up.

## 2026-06 — SBM: Live P&L per sub-position
- Request: each sub-position card shows live profit/loss from current price.
- Frontend Trades.jsx SBMModal: now accepts livePrice prop (passed from BotRow `live` = websocket ticker, falls back to data.current_price). curPx = livePrice||current_price.
  - Overview grid: added "Current Price" + total "Live P&L" (qty*(curPx-avg), green/red).
  - LevelCard: for FILLED positions with qty>0, added bottom "LIVE P&L" row = (curPx-entry)*qty with % ((curPx/entry-1)*100), green (+)/red (-). PENDING shows none. testid sbm-pnl-{level}.
- Live-updates via websocket price through BotRow re-render.
- Verified: seeded NEAR mc_limit=7/mc=5, screenshots show Current Price $4.036, overview Live P&L +$40.9, per-card P&L (SO1 +$6.37/+63.72%, SP5 +$9.69/+96.88%), pending 6-7 no P&L. Test data cleaned.

## 2026-06 — SBM cards restyled to match Trade-screen coin card
- Request: make each sub-position card look like the Trade section coin card (same size/style) with all key info inside — classic/consistent look.
- Frontend Trades.jsx SBMModal LevelCard redesigned to mirror BotRow: container rounded-xl px-3 py-2.5 + CARD, 1.5px colored border when filled (blue for safety, violet for sub-beam). Header = CoinIcon(32) + title (Safety Order N / Sub-Position N + SUB-BEAM chip) + status line "{sym}/USDT · FILLED/PENDING" + status dot + check/clock icon. Bottom 3-stat row (flex items-end justify-between): Avg Entry (price + "qty sym · $amount"), Live P&L (green/red + %, "—" for pending), TP Target (accent price + +pct%). Kept testids sbm-entry/size/pnl/tp-{level}.
- Verified via seeded NEAR mc_limit=7/mc=5 screenshots: cards match trade-card look; filled show live P&L, pending show "—"; sub-beam violet accent. Test data cleaned.

## 2026-06 — SBM modal: remove top stats, fix "—" glitch, trade-card layout
- User video (ALT/USDT, 2/10): top stats grid to be removed; cards start directly; Safety Order 2 + below showed "—" entry (glitch); cards should match Trade coin-card layout.
- Root cause of glitch: ALT margin_config has a drop >=100% at a level → chain factor (1-drop/100) <=0 → entry_price=0 → "—". Fix: _sub_position_breakdown drop_at() now clamps drop to [0,90] so chained prices stay positive & descending (normal configs <90 unaffected; only pathological configs degrade gracefully).
- Frontend Trades.jsx SBMModal: removed the "Averaged position summary" Stat grid (Averaged Entry/Current Price/Position Size/Invested/Next Safety Buy/Live P&L) + unused Stat component & vars. Kept compact "Active Sub-Positions X/Y · STATUS" strip, then directly INITIAL SAFETY ORDERS (1-4) + SUB-BEAM MODE (5+) sections. LevelCard already mirrors trade coin-card.
- Verified via seeded glitch-repro bot (mc_limit=10, drop[1]=150%): all 10 levels now show positive entry/qty/TP (no "—"); screenshots confirm no top grid, trade-card layout, violet sub-beam split. Test data cleaned.

## 2026-06 — SBM active ONLY from 5th order (calls 1-4 = averaging, not active)
- Request: SBM must not show "active" until 4 safety orders done; calls 1-4 only build average. Active count should be 0 until a real sub-beam (5th+) position exists.
- Frontend Trades.jsx: added const SBM_START=5. BotRow sbmBeamCount=max(0, mcCount-(SBM_START-1)); sbmActive = hasPos && sbmBeamCount>0. Badge + SBM button now use sbmBeamCount (badge hidden when <1). SBMModal: beamFilled=max(0,mcCount-(subStart-1)), beamTotal=mcLimit-(subStart-1), beamActive=hasPos&&beamFilled>0. Active-count box shows beamFilled/beamTotal; STATUS = ACTIVE (violet) if beamActive else AVERAGING (mcCount>0) / BASE ONLY / IDLE.
- Verified: NEAR mc=2 → no trade-card badge, modal "0/6 · AVERAGING"; ADA mc=6 → badge "SBM 2". Test data cleaned.

## 2026-11 — Diwali banner swap (DONE) + $3 activation cashback (PENDING)
- DONE: BannerCarousel.jsx bonanza slide + Bonanza.jsx hero image → Diwali image (artifacts/f1327da6055d512b_file_00000000309881f4...png). Title "Durga Puja Special" → "Diwali Special". Durga refs removed. Verified image 200 + screenshot renders.
- Countdown already exists in Bonanza.jsx (reads backend deadline). Currently shows "Offer Ended" since BONANZA_OFFER deadline=2026-10-19 (past).
- PENDING (next focused step — changes real money logic, needs cron skill + testing):
  * New offer model: $3 cashback per ID that pays FULL $50 activation within campaign window (START 2026-11-06 00:00 IST, END 2026-11-09 00:00 IST = 2026-11-08T18:30:00Z). NOT referral-tier based.
  * Make offer live with running countdown (set deadline). Do NOT just flip current deadline — that activates the OLD tier payout (5 dirs→$10 etc). Must replace logic first.
  * Auto-credit $3 to Asset Wallet when countdown hits 0 (cron/scheduled). No manual claim. Only activated-in-window IDs. Once per ID, dedup (bonanza_claims style unique index). Maintain cashback history in Asset Section. No cashback if activation/payment failed. Effective cost $47.
  * Verify activation+payment records before crediting. Need to confirm where activation ($50) + timestamp are stored and what "Asset Wallet" maps to (bot_wallet vs main wallet).

## 2026-11 — Diwali 6% ID-activation cashback (REPLACED tier offer) — DONE
- Offer model changed from referral-tier to SELF-ACTIVATION cashback: user pays full $50 to activate own ID within window → 6% ($3) auto-credited to Asset (bot) wallet after countdown. No manual claim. Once per ID, dedup via bonanza_claims unique (user_id,offer_id).
- Window: start 2026-11-05T18:30Z (06 Nov 00:00 IST), deadline 2026-11-08T18:30Z (09 Nov 00:00 IST). Server time currently in-window → offer LIVE, countdown running.
- Backend server.py: BONANZA_OFFER now {id diwali_cashback_2026, start, deadline, activation_price 50, cashback_pct 6}. _get_bonanza_offer auto-migrates stale tier config. New _bonanza_cashback_amount, _bonanza_eligible (activated_at in window + activation_fee_paid>=price), _bonanza_credit_user (fixed $3, dedup, bot_wallet + bot_txn "bonanza" + rewards), _bonanza_payout_sweep (post-deadline, iterates bot_wallets activated-in-window). get_bonanza/claim_bonanza rewritten. admin_set_bonanza + BonanzaConfigIn now take start/activation_price/cashback_pct. Cron /api/cron/bonanza-payout (every 15m) unchanged — will auto-credit after deadline.
- Removed _bonanza_reward_for/_activated_direct_count (tier helpers).
- Frontend: Bonanza.jsx tier cards replaced with cashback card ($50/+$3/$47 + eligibility badge + auto-credit note); title "Diwali Special"; hero=Diwali image. BannerCarousel slide=Diwali image. Dashboard showcase image→Diwali banner (links to /bonanza).
- Verified: curl /bonanza (live, countdown), direct logic test (in-window $50→$3 once, dedup, before-window/partial-pay rejected), history note correct. Screenshot shows live countdown + cashback card.
- test_credentials: demo.team1@tgxbot.com / Test@12345 (unchanged).

## 2026-11-09: Hyperliquid SPOT exchange integration (no-KYC, non-custodial)
- User requirement path: no private-key sharing → no-KYC CEX API → settled on **Hyperliquid SPOT only** (no perps/leverage, so funds can't be liquidated to zero). Uses the Agent/API-wallet pattern (trade-only key, can NEVER withdraw).
- Backend server.py (added before _execute_trade):
  - SDK: `hyperliquid-python-sdk` + eth-account (installed; eth-utils auto-downgraded to 5.3.1, backend imports OK).
  - `_HL_SPOT_BASE` map: BTCUSDT→UBTC, ETHUSDT→UETH, SOLUSDT→USOL, HYPEUSDT→HYPE, FARTUSDT→UFART, PUMPUSDT→UPUMP (all vs USDC). Pair/price resolved at runtime via spot_meta + all_mids() keyed by `@index`.
  - Helpers: `_hl_public_info`, `_hl_resolve_pair`, `_hl_round_size`, `_hl_price`, `_hl_parse_fill`, `get_user_hyperliquid`, `_execute_hyperliquid_real` (mirrors `_execute_lbank_real`: market_open buy by size=amount/px, sell by base qty clamped to spot_user_state balance; updates bot/wallet/txn; exchange="hyperliquid").
  - `_execute_trade`: conn_ex detection adds hyperliquid (priority lbank>kucoin>hyperliquid>binance); routes to `_execute_hyperliquid_real` when mode real/testnet, else demo→shared sim.
  - Endpoints: POST/GET/DELETE `/hyperliquid/bind` (collection `hyperliquid_keys`: account_address, agent_key_enc, mode demo/testnet/real; one-exchange-per-account enforced; real/testnet validates addr regex + agent key parse + spot_user_state reachability). GET `/hyperliquid/pairs` (public, 6 symbols + live price). GET `/hyperliquid/account` (balances + open orders via main address).
- Frontend:
  - ExchangeList.jsx: Hyperliquid added at top of EXCHANGES ("No-KYC · Non-custodial Spot"), SUPPORTED set + hyperliquidBind state/bindOf/activeId/connectedId.
  - BindAPI.jsx: EX.hyperliquid entry `walletStyle:true` (modes demo/testnet/real). Wallet-style form: hides IP-whitelist card, shows green "No KYC · Non-custodial · agent key can never withdraw" note, inputs become "Main Wallet Address" + "Agent Private Key", HL-specific testnet/real warnings + tip. doBind sends {account_address, agent_private_key, mode}.
- VERIFIED (preview): /hyperliquid/pairs live prices (UBTC $73865 etc.); demo bind→GET→delete; bad-address 400. Screenshots: exchange list shows Hyperliquid+Bind; bind page wallet-style form renders, testnet mode toggle works.
- NOT YET VERIFIED (needs user's real HL agent key + funded account): live spot BUY/SELL order execution E2E. Code path complete, mirrors proven LBank path.
- LIMITATION / Phase-2 backlog: Trade/coin UI still lists 518 Binance symbols; only the 6 mapped coins trade on HL (others error at trade time via _hl_resolve_pair). Should restrict coin picker when HL connected. Charts/klines still from Binance public (UBTC price ≈ BTC). Fees approximate (HL spot ~0.07% taker).

## 2026-11-09 (cont): Hyperliquid QA fixes & verification
- Moved Hyperliquid to list position #9 (ExchangeList EXCHANGES array, after Gate, before KuCoin which is now #10).
- Relabelled credential field "Agent Private Key" → "Agent API Key" (BindAPI.jsx label + placeholder "Agent / API key (trade-only)" + keyHint), per user request.
- Self-tested (all pass): mainnet pair resolution + live prices for all 6 symbols; size/price rounding; fill parser (filled + error); testnet signing/connectivity (generated agent key → signed order reached HL, parser surfaced response); DEMO BUY→SELL cycle on SOLUSDT with HL connected (txns recorded).
- testing_agent iteration_33: 6/9 backend pass + all frontend pass. Found gap: binance/kucoin/lbank bind endpoints did not block when hyperliquid already connected. FIXED — added hyperliquid_keys check to all three bind endpoints; verified 400 returned. One-exchange-per-account now fully bidirectional.
- STILL PENDING (needs user's funded HL account + agent key): real mainnet/testnet filled order E2E.

## 2026-11-09 (cont): Exchange list status pills reworked
- ExchangeList.jsx pills now 3-state: connected/added exchange (ex.id===activeId) → green "Active"; SUPPORTED exchanges (binance/kucoin/lbank/hyperliquid) → blue "Live"; all others (API work not done) → grey "Soon". Removed old "Bind"/"Not Bound"/"Demo" pill text. Top connected-card status label → "Active".
- Screenshot-verified: Binance/Hyperliquid/KuCoin/LBank show "Live", rest show "Soon", demo-bound HL shows "Active".

## 2026-11-09 (cont): Security Centre — Password & Transaction Password update (OTP-gated)
- Profile → "Security Centre" was wrongly routing to /guide (User Guide). Now routes to new /security page with ONLY two options (per user): Login Password update + Transaction Password update. Both require email OTP — nothing updates without it.
- Backend server.py (after withdraw_otp_verify): new `security_otps` collection.
  - POST /auth/security-otp/send (auth) — 6-digit OTP to logged-in user's own email via existing _send_otp_email(…,"security"); OTP_RESEND_COOLDOWN(60s)+OTP_TTL(300s); replace_one upsert.
  - `_consume_security_otp(uid, code)` — validates (exists/not-used/not-expired/attempts<5/code sha256 match) then atomic single-use consume via find_one_and_update(used!=True).
  - POST /auth/password/update (auth) {code,new_password(min6)} → consume OTP → set password_hash=hash_password().
  - POST /auth/txn-password/update (auth) {code,new_password(min4)} → consume OTP → set txn_password_hash.
  - Added "security" purpose to _send_otp_email label/short dicts + HTML heading ("Confirm your security update").
- Frontend: new pages/SecurityCentre.jsx (expandable cards, new+confirm pw, Send OTP→enter OTP→Update, resend countdown). Route /security in App.js; Profile.jsx item to:"/security".
- VERIFIED (script, demo.team1): valid OTP updates login pw (old rejected/new works), wrong OTP→400, short pw→422, cooldown→429, txn-pw update changes+verifies hash, OTP single-use consume. Credentials RESTORED to Test@12345 + txn restored. Frontend screenshot confirms page shows only the two options with OTP flow.
- Note: preview EMAIL_OTP_MODE="managed" (real email, no demo_otp). Password min length: login 6, txn 4.

## 2026-11-09 (cont): Security Centre flow reworked (verify-first) + equal cards
- Per user: both option cards now identical compact size (no inline expand). Tapping a card opens a MODAL flow: Step1 "Are you sure?" confirm (English, Cancel / Yes, Continue) → Step2 send+enter OTP → Verify → Step3 New + Confirm password → Update.
- Backend: added POST /auth/security-otp/verify {code} (marks verified, not consumed). security_otps now stores verified flag. /auth/password/update and /auth/txn-password/update NO LONGER take code — they require a verified+unused+unexpired OTP and consume it via `_consume_verified_security_otp` (atomic find_one_and_update verified&used!=True).
- Frontend SecurityCentre.jsx rewritten: equal cards + modal with 3 steps.
- VERIFIED (script): update-without-verify→400, wrong OTP→400, verify→update works (old pw rejected/new works), reuse consumed→400, txn update works. Screenshots: equal cards + "Are you sure" popup. Credentials restored to Test@12345.

## 2026-11-09 (cont): Bot-difference — skipped rank-steps → company reserve
- User rule: in the activation "Bot Difference" (rank-differential) cascade, an upline must earn ONLY ONE rank-step (= share, e.g. 2.04). Any intermediate skipped rank-steps (where no member held that rank) must go to COMPANY RESERVE instead of being absorbed/doubled by the upline. Applies to every skipped step (mid-chain and top). Maximize leftover to company/admin.
- Changed in bot_wallet_activate (server.py ~line 4935): was `diff_amt=(up_level-highest)*share` all to upline. Now: upline gets `share` (1 step); `(steps-1)*share` credited to company_reserve via _credit_admin_revenue with note "Bot difference skipped rank-steps → reserve". `distributed` includes both so final remainder accounting stays correct.
- NOT changed: trading-commission differential (_distribute_trading_deduction) is a %-based model whose unreached budget already goes to company_reserve (line ~4731) — no doubling issue; left as-is.
- VERIFIED e2e (script): chain U→A(LEVEL1 sponsor)→B(LEVEL3, jumps 2 steps). B received exactly 2.04 (not 4.08); company_reserve got 2.04 skipped-step. PASS. Test users cleaned up.

## 2026-11-09 (cont): Trading-commission differential — same skipped-steps → company rule
- Applied the same rule to trading-commission differential (_distribute_trading_deduction): each active upline now earns ONLY their OWN rank-level increment (pct(level) − pct(level-1), clamped to current highest). Any lower rank-levels not occupied by an active upline → company_reserve (note "Trading differential skipped rank-steps → reserve"). Top unreached budget still → company_reserve (existing). Added RANK_PCT_BY_LEVEL constant.
- IMPACT: uplines now earn much less (only own single rank increment, e.g. 0.75%) vs previously whole cumulative span; the difference goes to company/admin — per user request to maximise admin reserve.
- VERIFIED e2e (script, _distribute_trading_deduction, profit 100/deducted 25): chain trader→A(L2)→B(L5): A=0.75%, B=0.75%, skipped-steps reserve=5.0, top budget reserve=5.5, TOTAL=12.0% conserved. PASS.

## 2026-11-09 (cont): Support income — same skipped-steps → company rule
- Support income (10% of direct pot, activation) previously let the first/upper uplines absorb MULTIPLE skipped support-slots. Now each upline earns only ONE support-step (support_share); first upline still gets support_base (10% of base). Skipped support-slots → company_reserve (note "Support income skipped rank-steps → reserve").
- VERIFIED e2e (script): chain U→A(L1 sponsor)→B(L4, first upline jumps). A direct=8.0, B bot-diff=2.04 (+ 4.08 skipped→company), B support=1.0295 (0.8 base + 0.2295 one step), support skipped=0.2295→company. PASS.
- All three activation components (direct base to sponsor, bot-difference, support income) + trading-commission differential now consistently give an upline only their own single step; every skipped/unreached rank-step → company reserve.

## 2026-11-11: Fix — Trade page didn't recognise Hyperliquid
- Bug (user video): after connecting Hyperliquid, Trade screen still showed "Binance" and no balance.
- Cause: Trades.jsx only fetched binance/kucoin/lbank bind; no hyperliquid. EX_META lacked hyperliquid.
- Fix: added hyperliquid to EX_META (quote USDC), fetch /hyperliquid/bind, include in connected/connId detection, balance parse for HL (balances[].coin==USDC → total), dynamic quote label, connect-banner copy. Verified via screenshot: Trade now shows "Hyperliquid" (Demo). Live USDC balance shows when bound in real/testnet mode.

## 2026-11-11 (cont): Hyperliquid logo + spot/perp balance fix
- Logo: coingecko URL (markets/images/1248) returned 403 → only "HL" mono showed. Generated a hosted HL logo (emergent static URL) and used it in ExchangeList.jsx EXCHANGES + Trades.jsx EX_META. Verified logo 200 + screenshot shows it at #9.
- Balance: user had ~$19.27 but Trade showed 0.00 USDC. Cause: funds are in Hyperliquid PERP/unified account; we only read SPOT (spot_user_state → 0). Fixed /hyperliquid/account to also read perp info.user_state marginSummary.accountValue and return usdc_spot / usdc_perp / usdc_total. Trades.jsx now shows usdc_total for HL.
- IMPORTANT caveat for user: spot trading needs USDC in the SPOT wallet; the $19.27 is in the perp wallet. Card now shows total so funds are visible, but to actually spot-trade they must transfer USDC Perp→Spot inside Hyperliquid.

## 2026-11-11 (cont-2): HL Spot/Perp balance breakdown + real logo
- Used user's official uploaded logo.png (artifact c48ff1bb886e9d5b_logo.png) in ExchangeList.jsx #9 + Trades.jsx EX_META. HTTP 200 verified.
- Added Spot/Perp USDC breakdown under HL balance in Trade card (data-testid=hl-balance-breakdown): "Spot X · Perp Y" from /hyperliquid/account usdc_spot/usdc_perp. Resolves user confusion about where the ~19.27 USDC sits.
- User's HL app screenshot shows "Avail to Trade 19.27 USDC" on PERP panel (Cross/10x) → funds likely in Perp, not Spot. App trades spot-only, so a Perp→Spot USDC transfer inside HL is needed before spot orders fill.

## 2026-11-11 (cont-3): Bot Start on Hyperliquid + $10 min order fix (PRODUCTION / self-hosted)
- Env note: app is SELF-HOSTED on user's VPS (/opt/tradeskill, systemd service `tradeskill-backend` uvicorn :8021, nginx static frontend). Code flows via GitHub repo kriti11111g-cloud/Tradeskill → `git pull` + `systemctl restart tradeskill-backend` (backend) + `yarn build`+`reload nginx` (frontend). Emergent preview changes are NOT live until Save-to-Github + pull + restart on the VPS.
- Bug 1 (start error): bot-start gate, manual DCA gate, and `_has_connected_exchange()` only recognised Binance/KuCoin/LBank → Hyperliquid-connected users got "Please connect an exchange…". Fixed by adding db.hyperliquid_keys to all three (server.py ~1959, ~2113, ~3379). User's prod still showed old error until they restarted backend (they had only reloaded nginx).
- Bug 2 (no first buy): logs showed `HYPEUSDT: first buy failed: Hyperliquid order error: Order must have minimum value of 10 USDC`. Cause: `_hl_round_size` rounds BUY size DOWN to the lot step so a $10 first-buy notional fell to ~$9.37 (0.13 HYPE @ $72). Fix: added HL_MIN_ORDER_USDC=10.0 constant; in `_execute_hyperliquid_real` BUY path, if sz*px < $10 bump sz UP to next lot via ROUND_UP so notional clears $10 (HYPE $10 → 0.14 ≈ $10.09). Verified logically for szd 0/1/2/4. Needs user to Save-to-Github + pull + restart backend on VPS to go live; real-order confirmation pending on their server.
- SECURITY: user pasted a Hyperliquid agent private key in chat — advised repeatedly to REVOKE and regenerate. Never used/stored it.

## 2026-11-11 (cont-4): Revenue profit-detail showed wrong exchange (Binance) for Hyperliquid
- Bug (user video): Trading Profit detail of a Hyperliquid HYPE sell showed exchange "BINANCE" + quote "USDT" (should be HYPERLIQUID + USDC). Backend txn correctly stores exchange="hyperliquid"; the frontend only mapped kucoin-vs-binance and defaulted everything else to Binance.
- Fix (frontend only, Revenue.jsx): replaced the isKucoin/binance IIFE with a 4-exchange META map (binance/kucoin/lbank/hyperliquid) → correct label + logo (Hyperliquid uses official logo.png). Quote currency now dynamic: hyperliquid→USDC else USDT, applied in collapsed row pair label (line ~60), detail pair label (~94) and Deal Amount (~126). JSX parse verified.
- Deploy: frontend-only → Save-to-Github + on VPS `git pull && cd frontend && yarn build && systemctl reload nginx` (no backend restart). Real confirmation pending on user's server.
- Confirmed working earlier in same session: $10-min BUY fix is LIVE on prod — HL trade history showed bot BUY 0.14 HYPE (11:27) and a manual SELL 0.13 HYPE (11:29). Revenue correctly excludes loss/break-even sells (only profit>0 shown).

## 2026-11-17: LIVE bot config edits ignored (stale DCA trigger) — FIXED
- Bug (user video): editing a RUNNING bot's Margin Config (drop % / multiplier) didn't change behaviour — next DCA fired at the OLD drop. Cause: `_bot_tick` read the stored `next_buy_price` field (computed only at the last buy) instead of recomputing from the current margin_config. Multiplier WAS fresh (`_get_margin_rule` each tick); only the drop-derived trigger price was stale.
- Fix (backend only, server.py):
  1. `_bot_tick` (~3427): next_buy now recomputed every tick = avg_price*(1 - _get_margin_rule(bot, mc_count).drop/100); stored next_buy_price no longer read for the trigger.
  2. `upsert_bot` (~1886): when editing an existing bot with avg_price>0, recompute & persist next_buy_price from the NEW margin_config so UI reflects it immediately.
- Verified via API (mlm.newbie): position avg=100 drop=5% → next_buy_price 95.0; edit drop→20% → recomputed to 80.0 (was staying 95.0 before). Already-fired calls unchanged (by design); only the NEXT safety order uses new config.
- Deploy: backend-only → Save-to-Github + on VPS `git pull && sudo systemctl restart tradeskill-backend` (no frontend rebuild).

## 2026-11-20: Bots traded on wrong (old/disconnected) exchange — LBank hijack — FIXED
- Bug (user video): Hyperliquid connected but a NEAR/USDT bot showed "Last order failed: LBank rejected order (10008): currency pair nonsupport". Orders were going to LBank even though user switched to Hyperliquid.
- Cause: `_execute_trade` resolved the execution exchange by a HARDCODED priority over key collections (lbank → kucoin → hyperliquid → binance), ignoring the user's `active_exchange`. Leftover lbank_keys (not deleted) therefore hijacked every trade.
- Fix (server.py ~3139): resolve conn_ex by the user's `active_exchange` first (if it has bound keys), else fall back to the key-collection scan. bot.exchange self-heals to conn_ex each trade.
- Verified via standalone DB-state test: leftover lbank+hyperliquid keys with active=hyperliquid → conn_ex=hyperliquid (was lbank before); fallbacks intact. RESULT PASS.
- Note: if a pair (e.g. NEAR) isn't on Hyperliquid spot, bot now returns an accurate HL error instead of LBank's. Advised user to also Disconnect LBank to purge leftover keys.
- Known related (NOT yet changed): frontend connection detection (Trades.jsx ~774, ExchangeList.jsx ~70, TradeSettings.jsx) uses the same hardcoded priority and may display the wrong active exchange if stale keys linger — fix if user reports UI showing wrong exchange.
- Deploy: backend-only → Save-to-Github + `git pull && systemctl restart tradeskill-backend`.

## 2026-11-20 (cont-2): Multi-account on one device showed previous user's data — FIXED
- Bug (user): logging into a 2nd/3rd ID on the same phone briefly showed the PREVIOUS account's data (team/rank/dashboard), then refreshed to the new one; stale data persisted even after logout.
- Cause: all data caches in localStorage (`tgx_cache_*` via useCachedState for Dashboard/Rank/Referral/Rewards/Market; plus `tgx_trade_cache`, `tgx_wallet_cache`, `tgx_revenue_cache`, `tgx_market_cache`, `hubx-rank-level`) are GLOBAL keys (not per-user) and were never cleared on auth transitions.
- Fix (frontend only, context/AuthContext.jsx): added `clearUserCaches()` that removes all `tgx_cache_*` + `ts_avatar_*` prefixed keys and the exact data-cache keys; called on login, register AND logout. Keeps theme + global banners. Impersonation keys left to their own flow.
- Verified via browser test on preview: seeded stale caches all removed after login (new user's fresh caches written instead); after logout only global tgx_banners_cache remained and token gone.
- Deploy: frontend-only → Save-to-Github + `git pull && cd frontend && yarn build && systemctl reload nginx`.

## 2026-11-20 (cont-3): Only 6 Hyperliquid coins tradeable — made DYNAMIC (all HL spot coins)
- User ask: "Hyperliquid spot pe jitne bhi coin hain sabhi me trade hona chahiye." App had a hardcoded `_HL_SPOT_BASE` of only 6 coins (BTC/ETH/SOL/HYPE/FART/PUMP).
- Fix (backend only, server.py):
  - Added `_hl_spot_universe(info, net)` — builds {BASE_UPPER: pairinfo} for ALL USDC-quoted HL spot pairs from live `spot_meta()`, cached 5 min (HL currently lists ~337 USDC pairs).
  - Added `_hl_candidate_names(symbol)` — tries explicit override (_HL_SPOT_BASE kept as overrides), direct base, and Unit-bridged "U"+base (majors listed as UBTC/UETH/USOL/UAVAX/UWLD/UBONK/UENA/UZEC…).
  - Rewrote `_hl_resolve_pair` to match against the full live universe (no hardcoded list). Raises "{coin} is not listed on Hyperliquid spot" when truly absent.
  - `start_bot` pre-check now resolves against the live universe (run_in_threadpool) and returns a clear message for unlisted coins; transient market errors don't block.
  - `_bot_tick` first-buy: clears stale `last_trade_error`/`stop_reason` on success; stores current error and auto-stops on permanent errors (Insufficient / not listed / not found / nonsupport) so the red banner always reflects reality and the bot doesn't tight-loop.
- Verified (real HL spotMeta + live endpoint): BTC→UBTC, ETH→UETH, SOL→USOL, AVAX→UAVAX, WLD→UWLD, BONK→UBONK, ENA→UENA, ZEC→UZEC, PUMP/FART/HYPE resolve. NEAR/XRP/DOGE/ADA/BNB return "not listed on Hyperliquid spot" (they exist only on HL PERP, not spot). Start endpoint: NEAR/XRP blocked with clear msg; BTC/AVAX pass HL check.
- IMPORTANT reality: HL spot coin set ≠ Binance. Many Binance coins (NEAR, XRP, DOGE, ADA, BNB) are NOT on HL spot (only perps, which app excludes). New Bot still picks from /market (Binance) — a dedicated HL coin picker would be the proper long-term UX (backlog).
- Deploy: backend-only → Save-to-Github + `git pull && systemctl restart tradeskill-backend`.


## 2026-11-20 (cont-4): Pool (Royalty Pools) page UI redesign — DESIGN ONLY
- User gave a reference image + exact spec; "sab code sahi, bass designing" (no data/logic change).
- Redesigned frontend/src/pages/Rewards.jsx (route /rewards) to match reference: blue gradient card headers with icon + green "Total Pool" badge; 3-col grid V2-V10 each cell = blue level header strip + light-green amount box; official green Tether (USDT) logo (coingecko img 325) before every amount instead of "$"; white bg, thin light-blue borders (#CBDDFA), navy amount text, blue time badge in cutoff note; bottom nav preserved. Added Info icon in PageHeader right.
- Kept ALL data bindings unchanged: /pool/summary -> activation_pool/trading_pool arrays (l.level, l.balance), activation_total/trading_total, next_cutoff_at. Only replaced fmtUSD ($) with fmt2 + USDT logo per spec.
- Verified via screenshot (mobile 430px): layout matches reference; preview amounts 0.00 (no pool data for test user) - real values show on prod.
- NOTE for user: reference Trading total $0.54 vs sum of listed amounts $0.55 - this is backend distribution data (left untouched per user instruction).
- Deploy: frontend-only -> Save-to-Github + `git pull && cd frontend && yarn build && systemctl reload nginx`.

## 2026-11-20 (cont-5): App slowness — Market endpoint cached
- User: whole app feels slow across login/market/rank/pool/trade-settings/assets/referral.
- Measured all endpoints: only /api/market/pairs was slow (~1.3s); it re-fetched Binance full 24hr ticker (2000+ symbols) on every request. Others were already fast (0.12-0.27s).
- Fix (server.py pairs_summary ~1126): now uses existing _all_tickers_cached() (60s TTL) instead of a fresh fetch each call. Verified: cold 1.9s, warm 0.13-0.17s (~10x faster).
- Remaining perceived lag = client network latency / one-time bundle load (infra, not code). Frontend already caches many pages via useCachedState.
- Deploy: backend-only → Save-to-Github + git pull + systemctl restart tradeskill-backend.

## 2026-11-25: Hinglish -> English UI text
- User wanted all Hindi/Hinglish UI text in English (screenshot: Forgot Password).
- Fixed: ForgotPassword.jsx (6 strings), BindAPI.jsx (Main-account-address warning), AdminPanel.jsx (tier validation toast). Full frontend scan (Hinglish tokens + Devanagari) now returns zero remaining strings. Verified Forgot Password page in English via screenshot.
- Deploy: frontend-only -> Save-to-Github + git pull + yarn build + reload nginx.

## 2026-06 (cont-6): Admin — inject synthetic ACTIVE members in one leg (pool-excluded)
- User: under one ID (e.g. TSK100004), add 109 ACTIVE members in a single leg via admin; those 109 must NOT enter the pool.
- Backend (server.py):
  - AdminInjectTeamIn {leg: left|right, count:1..5000 (default 109)}.
  - POST /admin/users/{uid}/inject-team — creates a vertical CHAIN of `count` synthetic users in ONE leg under target. Each: activated=True (counts for team/rank), synthetic=True, pool_excluded=True, injected_root=target_id, injected_batch, rank Level 1, NO bot_wallet (so never a pool recipient). UIDs reserved via single counter bump; insert_many.
  - GET /admin/users/{uid}/synthetic — returns current synthetic_team count.
  - POST /admin/users/{uid}/remove-synthetic — delete_many narrowly {injected_root, synthetic:True} (admin action only; never touches real users).
  - _run_royalty_distribution pool query now filters pool_excluded!=True AND synthetic!=True (defensive; synthetic are Level1 + no activated wallet anyway).
- Frontend (AdminPanel.jsx): in User Details modal -> "Add Active Members (One Leg)" card: left/right toggle, count input (default 109), Add button, Remove Synthetic button, live synthetic count. testids: admin-inject-team/-leg-left/-leg-right/-count/-submit/-remove-synthetic/admin-synthetic-count.
- Verified (preview, minted admin token): inject 109 -> 1 direct child + chain, all leg=left, activated, pool_excluded, rank Level1, 0 activated wallets; TSK100004 total_active_team=109; remove -> 0; re-inject -> 109. Pool query excludes them.
- Deploy: backend + frontend -> Save-to-Github + git pull + yarn build + reload nginx + systemctl restart tradeskill-backend.

## 2026-06 (cont-7): Production build fix — Node 18 `crypto is not defined`
- User's server (Node v18.20.8) failed `yarn build`: ReferenceError crypto is not defined at serialize-javascript@7.0.5 index.js:54 (via css-minimizer-webpack-plugin). Pod uses Node 24 so preview built fine. This blocked deploy of the inject-team feature -> caused "not found".
- Fix: frontend/package.json build script -> "NODE_OPTIONS=--experimental-global-webcrypto craco build". Flag exposes global webcrypto on Node 18; accepted (no error) on Node 24 too. Verified full build succeeds in pod (Done in 29.53s). START script unchanged.
- Deploy: Save-to-Github + `cd /opt/tradeskill && git pull && cd frontend && yarn build && cd .. && sudo systemctl reload nginx && sudo systemctl restart tradeskill-backend`.

## 2026-06 (cont-8): Cycle mode SMART RE-ENTRY after sell (no same-level re-buy)
- User concern: in Cycle mode, after a take-profit SELL the bot re-bought IMMEDIATELY at market (server.py _bot_tick had "HiTechBot style — immediate re-entry, no wait"). If market kept falling, re-entry at the exit level caused loss.
- Fix (server.py _bot_tick, position_qty==0 block): after a completed cycle (last_sell_price>0) the bot now WAITS — tracks the local low (reentry_low) as price falls, and only fires the next cycle's first buy once price rebounds buy_in_callback% (default 0.25%, user-customisable) off that low = a confirmed green-candle bounce. Re-entry therefore happens LOWER than the sell price. Fresh Start (user clicks Start) still buys immediately (start_bot now resets last_sell_price/reentry_low=0; buy fires on first tick since last_sell_price==0).
- get_bot now exposes reentry_armed + reentry_trigger_price + trigger_state "reentry_armed" (frontend doesn't render trigger states yet → no UI break).
- Verified via demo simulation (_test_reentry.py, since removed): (1) fresh start buys @100 instantly; (2) after sell@100, waits through 100→98→97, does NOT buy at +0.206% bounce, BUYS at +0.309% bounce (97.30, lower than exit); re-entry state cleared; (3) market-only-up after sell → re-enters on +0.30% confirmed bounce (not stuck). TP/DCA/sub-position logic untouched.
- Deploy: backend-only → Save-to-Github + git pull + yarn build + reload nginx + restart tradeskill-backend.

## 2026-06 (cont-9): Buy-in callback now applies to FIRST ENTRY too (not only re-entry)
- User: even the very first entry (on Start) must wait for the green signal — if market is falling at Start, buy NOTHING until price bounces buy_in_callback% off the tracked low. Must respect custom cb (0.3/0.35/0.5%).
- Change (server.py _bot_tick position_qty==0 block): removed the `last_sell>0` gate — now the buy-in-callback green-bounce wait applies to BOTH fresh Start AND cycle re-entry whenever buy_in_callback>0. Tracks reentry_low from the moment bot is armed; buys only on +cb% rebound. (cb==0 → immediate buy fallback.) get_bot reentry_armed now = position flat + running + buy_cb>0.
- Verified (demo sim, removed): (1) fresh start while falling 100→93 = no buy, bought @93.25 on +0.269% bounce; (2) fresh start rising = buy on +0.30%; (3) cb=0.5% ignored +0.30%, bought @+0.55%; (4) cb=0.35% ignored +0.30%, bought @+0.375%; (5) re-entry-after-sell regression still waits. Safety-order trailing DCA (C1/C2) already works the same way (verified cont-8 era).
- Deploy: backend-only → Save-to-Github + git pull + yarn build + reload nginx + restart tradeskill-backend.

## 2026-06 (cont-10): Live "waiting for buy signal" card + SELL logic confirmed
- SELL (take-profit) logic (server.py _bot_tick, unchanged — explained to user): trailing. tp_trigger=avg*(1+whole_take_profit_ratio%). Once price crosses it, peak_price tracks UP with the price (profit rides green candles). Sells only when price pulls back whole_take_profit_callback% off the peak (red pullback) AND still > avg. If price falls back below avg, peak disarms so DCA takes over. = mirror of the buy logic.
- NEW (Trades.jsx BotRow): soft blue info card shown when bot is RUNNING and FLAT (position_qty==0) and no error — tells the user in English the bot won't buy while price falls and will buy after a +buy_in_callback% green bounce, showing the tracked low + live buy-trigger price. Different copy for first-entry vs post-sell re-entry (uses last_sell_price/cycles_completed). Card auto-disappears once a position opens (hasPos). Uses bot.reentry_low/buy_in_callback from list_bots raw docs; list polls every 30s + live ticker price. testid bot-waiting-entry-{symbol}. Frontend compiled clean.
- Deploy: backend already has reentry fields; frontend+backend → Save-to-Github + git pull + yarn build + reload nginx + restart tradeskill-backend.

## 2026-06 (cont-11): SBM sub-position TP bug — was selling at previous average, not the set %
- Bug (from user video, ZEC/USDT): sub-beam cards labeled "+1.25%" but TP Target price = previous average (e.g. Sub-Position 5 entry $695.99, target $748.05 = actually +7.5%). Engine stored sub tp_price=prev_avg and sold there → booked far more than the user's 1.25% setting; label misleading.
- Fix (server.py): sub-position TP now = sub's OWN entry × (1 + take-profit%). (1) sub SELL loop computes sp_tp = buy_price*(1+tp%) fresh (works for old+new subs), tp% from sub_position_tps[call-1] else whole_take_profit_ratio. (2) sub creation stores tp_price = entry*(1+tp%) + tp_pct. (3) _sub_position_breakdown always computes tp_price = entry*(1+tp_pct%) so card price matches the "+X%" label.
- Verified (demo sim): C5 entry 87.607 → TP 88.702 = exactly +1.25% from entry; sub sold alone at that target; display label & price consistent (1.25%).
- Behavior note: each sub-bin now books the set % quickly from its own entry (instead of recovering to the previous average). Deploy backend → Save-to-Github + git pull + restart tradeskill-backend (+ frontend build for the card).

## 2026-06 (cont-12): SBM autonomous recycling cycles (user-approved)
- User approval (ask_human): (1) sub-bins recycle +1.25% repeatedly, (2) re-buy waits for green signal (dip + buy_in_callback% bounce), (3) cycle ends when price reaches the level of the position directly above (ceiling) → lock profit.
- server.py _bot_tick sub block rewritten as a per-sub state machine: each sub has entry0, buy_price, qty, tp_pct, ceiling, state(holding/flat), reentry_low, cycles.
  - holding → scalp SELL at buy_price*(1+tp%); state=flat, cycles+=1.
  - flat → track reentry_low; re-BUY `amount` on +buy_in_callback% bounce (only if price < ceiling); state=holding, new buy_price.
  - ceiling reached (price>=ceiling): holding→SELL & retire (sub_position_closed), flat→retire. 
  - One action per tick (returns after acting). After any sub trade, restores margin_call_count/next_buy_price/dca_bottom_price to pre-tick snapshot so sub recycling does NOT corrupt the main DCA ladder (since _execute_trade BUY bumps mc_count).
- Sub creation: sets entry0, ceiling (= previous sub's entry0, or prev_avg for the first sub C5), state=holding, cycles=0. Old subs without ceiling fall back to stored tp_price (prev_avg).
- Events: sub_position_tp (scalp, has cycle#), sub_position_rebuy, sub_position_closed (has cycles count).
- Verified (demo sim): scalp→flat, green re-buy, 2nd scalp (recycle), ceiling retire (flat + holding), main mc_count protected. Deploy backend → Save-to-Github + git pull + restart tradeskill-backend.

## 2026-06 (cont-13): Sub-bin scalp sell is now TRAILING (ride up, sell on red pullback)
- User: sub-bin sell should mirror the main take-profit — after crossing +tp%, let price keep rising and sell only on a tp_callback% (0.25%) RED pullback from the peak, not instantly.
- server.py _bot_tick SBM holding branch: added per-sub `peak`. Arms when price>=entry*(1+tp%), tracks peak up; sells when price<=peak*(1-tp_callback%) and price>entry. peak reset to 0 on sell and on re-buy; initialised 0 at creation.
- Verified (demo sim): entry 90 armed at 91.125, rode to peak 92.5 (no sell), ignored -0.216% dip, sold at 92.2 on -0.324% red pullback = +2.44% (vs flat +1.25%). Recycling/ceiling/main-ladder-protection from cont-12 unchanged.
- Deploy backend → Save-to-Github + git pull + restart tradeskill-backend.

## 2026-06 (cont-14): SBM card — C5/C6 same avg + C7 price÷10 bug fixed
- Bug (user video, ZEC): C5 & C6 showed same Avg Entry ($705.72) and C7 showed $70.57 (=705.72/10). Cause in _sub_position_breakdown: (a) drop_at clamped drop to 90% so a 100% "OFF" call became f=0.1 → entry=prev/10; (b) that broke the chained ladder so pending levels collapsed onto the one above.
- Fix (server.py _sub_position_breakdown): drop_at returns raw %; levels with drop>=100 are marked disabled → entry_price/tp_price=0 (card shows "—") and they do NOT move the ladder; base reconstruction skips disabled rungs. Each pending level now = previous rung × (1 - its own drop%). Added "disabled" flag to each row.
- Verified (repro): C5=705.72(2%), C6=684.55(3%) now differ; C7/C8(100%)=0. Engine fill price (txn price) was already correct, so this was display-only; frontend already shows "—" when entry_price<=0.
- Deploy backend → Save-to-Github + git pull + restart tradeskill-backend (+ frontend build harmless).

## 2026-12-06 (cont-15): Per-call live P&L on Initial Safety Orders + fee/loss reconciliation
- User concern (SOL/XRP, multiple videos): app shows daily trading PROFIT but Binance account overview shows LOSS; "every trade auto-cuts in profit, still 1-week loss". Suspected SBM buy/sell bug.
- Investigation (NOT a trigger bug): (1) code `_bot_tick` SBM sells each sub only when `price > sp_entry` (line 3916) with its own `cost_basis` — no blending, always per-lot profit. (2) Bot NEVER sells at a loss → loss hides in HELD (un-sold) high-entry base coins (calls 1..sub_position_start-1) = floating loss. (3) Binance uses avg-cost, app uses per-lot → realized differs, but realized+unrealized total is identical. (4) revenue/summary (line 4397) sums only SELL profits, does NOT net floating loss → app headline looks like profit while account is down.
- From user Binance Trade Analysis (SOL 1wk): Buy total 2162.26, Sell total 2088.22, held 0.889 SOL, Realized −17.64 + Unrealized −3.77 = ~−21 loss. Binance fee tiny (~$4/wk, ~0.1%/trade). Confirmed loss is REAL (cash-in > cash-out via high-bought held coins), not a bug.
- Earlier accounting fix (prior cont): `_parse_fill` now nets SELL quote (USDT) commission from proceeds so recorded profit matches Binance net. Company 25% fee logic (line 3628-30, on gross profitable scalp) intentionally UNCHANGED to protect revenue.
- SHIPPED (frontend Trades.jsx LevelCard): Initial Safety Orders (Entry/C1/C2…) now show each filled call's OWN live P&L `+/-$X (±Y%)` under Order Entry (data-testid `sbm-init-pnl-{level}`). Uses already-computed curPx/pnl/pnlPct. Pending (unbought) cards show no P&L. Verified via screenshot: ZEC Entry −$0.18(−0.61%) red, C1 +$0.42(+1.42%) green, C2/C3 pending blank. Beam cards already had Live P&L.
- PENDING (user to decide via ask_human): whether to add a combined "Net P&L" (realized + floating + fees) headline that matches Binance, and where (user vs admin). Fee calc stays on gross regardless.

## 2026-12-06 (cont-16): Main card Floating P&L now = sum of ALL held lots (matches SBM detail)
- Bug (user video, ZEC): main bot card showed Floating P&L −$5.85 but SBM detail cards (Entry+C1+C2+C3 + C4+C5+C6) summed to −$10.07. Main card under-reported the loss.
- Root cause: main card used `position_qty × (live − avg_price)`, but `avg_price` is a RECYCLED basis (reduced by realized scalp profits), so it hid part of the floating loss. SBM detail sums each lot's own true entry.
- Fix (server.py): new helpers `_reconstruct_initial_fills(user_id, symbol, sbm_start)` (extracted from detail endpoint) + `_held_floating(cards, live_px)` (sums every FILLED card's (live−entry)×qty). (a) list_bots: for each bot with position_qty>0, fetch cached price + reconstruct fills + `_sub_position_breakdown` → set `held_qty`, `held_cost`, `floating_pnl`, `held_price`. (b) get_bot detail: same, exposes `floating_pnl`/`held_qty`/`held_cost`.
- Fix (Trades.jsx BotRow): main card floating now uses `held_qty*live − held_cost` when backend sends them (falls back to qty*avg otherwise). floatPct = floating/held_cost.
- Verified: ARBUSDT list `floating_pnl` −64.05 == detail sum of filled cards −64.05; ZEC render +$0.33 (+0.55%) = 0.074×815.32−60. Screenshot: main card renders clean.
- Note: for heavily-recycled bots the breakdown may enumerate <100% of position_qty; main now matches whatever the SBM detail shows (the reported bug). Deeper lot-enumeration completeness is a separate future item.
- Deploy: Save-to-Github + git pull + yarn build + restart tradeskill-backend.

## 2026-12-06 (cont-16b): REVERTED cont-16 — main card keeps engine avg-cost P&L (correct)
- cont-16 made the main card = sum of reconstructed held lots. On investigation this was WRONG: initial_fills are reconstructed from BUY txns since first_buy and do NOT subtract coins already sold, so held_qty could EXCEED actual position_qty (dev ZEC: lot held_qty 0.074 > real position_qty 0.054), producing wrong P&L (even wrong sign: +0.33 vs true −0.74).
- GROUND TRUTH: engine maintains avg_price as proper weighted AVG-COST (server.py _execute_trade: BUY → weighted avg; SELL → remove sold units at avg, keep avg). So `position_qty × (live − avg_price)` IS the correct, Binance-consistent unrealized P&L. The main card was already right.
- Why main (−5.85) < SBM detail sum (−10.07): avg-cost nets the realized scalp profits into the basis, so the whole-position loss is smaller than naively summing each held lot's gross loss (which double-counts coins already sold at profit). The main card is the authoritative total.
- Whole-position SELL gate (line ~4070): `price > avg_price` required → cycle only fully closes when net (incl. booked scalp profits) is break-even/profit. Sub-bins sell only above their OWN entry. So the bot does NOT sell at a net loss.
- REVERTED: Trades.jsx main card floating back to qty×(live−avg); removed list_bots held block, detail held fields, and `_held_floating`. Kept `_reconstruct_initial_fills` (used by SBM per-card display) and cont-15 per-card P&L.

## 2026-12-06 (cont-17): Main card "Net all" = total P&L of all trades (cash-in vs cash-out)
- Verified first (critical): avg-cost REPLAY from every transaction EXACTLY matches engine position_qty & avg_price for all bots (XRP/UNI 78 txns exact). So the main card Floating P&L (unrealized = qty×(live−avg)) was already CORRECT & Binance-consistent; the SBM per-card SUM overstates (per-lot notionals double-count).
- User ask: main card should show total P&L of ALL trades so far (match Binance overview), not just unrealized.
- SHIPPED: added "Net all" on the main bot card = position_value − net_invested, where net_invested = Σ(all BUY amount) − Σ(all SELL amount) lifetime. This is the irrefutable cash-flow total (realized + unrealized), matches the exchange.
  - Backend list_bots: lifetime aggregation now also sums `amount` per side → returns `net_invested` + `realized_profit` per bot (no extra query).
  - Frontend Trades.jsx BotRow: netPnl = qty×live − net_invested; shown as small green/red "Net all: ±$X" line under Floating P&L. data-testid `bot-netpnl-{symbol}`.
- Verified screenshot: ZEC dev → Floating −$1.05 (−2.34%) + Net all +$83.41; API cross-checked across 15 bots.
- Floating P&L (unrealized) kept as-is alongside. Company 25% fee logic untouched.

## 2026-12-06 (cont-18): SBM detail "TOTAL P&L · all calls" header + removed main-card "Net all"
- User: remove the "all profit" (the green "Net all" line added in cont-17) and instead show the FULL current total loss of all held calls at the top when opening a coin.
- SHIPPED (Trades.jsx):
  (a) Removed "Net all" line + its computation from the main BotRow card (cont-17 frontend reverted; backend net_invested/realized_profit fields left, harmless/unused).
  (b) Added a prominent "TOTAL P&L · all calls" bar at the top of the SBM modal = position_qty × (live − avg_price) with %, red/green. data-testid `sbm-total-pnl`. This is the authoritative avg-cost total (replay-verified = exchange).
- Verified screenshot: ZEC dev → header "TOTAL P&L · all calls −$0.72 (−1.59%)".
- KNOWN INCONSISTENCY (not yet fixed): the per-card "Average (All)" and per-card P&L come from RECONSTRUCTED initial fills, whose avg (~810.82) ≠ engine true avg_price (~828.98). So summing the cards ≠ the top total. Top total is correct; cards are for reference. NEXT: align initial-card basis to engine avg_price so cards reconcile exactly with the top total.

## 2026-12-06 (cont-19): SBM cards now RECONCILE with the top "Total P&L" (frontend)
- Problem (user video): top "Total P&L · all calls" (−$2.37, correct avg-cost) did NOT equal the sum of the per-call cards (−$7.37). Cards used each call's OWN entry → overstated (double-counts coins already scalped).
- Fix (frontend Trades.jsx, SBM modal — no backend change, uses live ticker so it matches exactly):
  - Derived the true averaged base from engine truth: subQty/subCost from holding sub-bins; baseQty = position_qty − subQty; baseCost = position_qty×avg_price − subCost; baseAvg = baseCost/baseQty; basePortion = baseQty×(live − baseAvg).
  - LevelCard P&L: SUB-BINS use own entry (independent); INITIAL (averaged) calls show their share of basePortion at the shared baseAvg (pnl = basePortion × qty/initReconQty; pct vs baseAvg).
  - "Average (All)" now shows baseAvg (engine-true) instead of the reconstructed initAvg.
  - Result: Σ(all card P&L) = basePortion + Σ(sub P&L) = position_qty×(live−avg_price) = the top "Total P&L" header = exchange. Math proven + screenshot verified (ZEC base-only: Entry −$0.15 == top −$0.15; Average(All) $856.13 = engine avg).
- Top "Total P&L · all calls" header unchanged (authoritative). Company 25% fee logic untouched.

## 2026-12-06 (cont-20): FIX — whole-position Take-Profit no longer dumps sub-bins at a loss
- Bug (user: One Shot sold 5-6 subs together at a loss): the whole-position TP (_bot_tick ~line 4029) triggered at `blended avg_price × (1+TP%)` and sold the ENTIRE position_qty (base + all sub-bins) at once. Because cheap sub-bin buys drag the blended avg DOWN, the trigger fired BELOW the base calls' true cost → high base calls sold at a loss. One Shot didn't cause it (it's just a mode); the whole-TP fires in both modes.
- User choice (confirmed): base calls (Entry..C{sub_start-1}) average together & sell at base_avg+TP%; every other (sub-bin) call sells ONLY above its OWN entry — no call sold below its buy.
- Fix (server.py _bot_tick TAKE PROFIT block): compute holding-sub qty/cost → base_qty = position_qty − sub_qty; base_avg = (position_qty×avg_price − sub_cost)/base_qty. TP now triggers on base_avg×(1+TP%), sells ONLY base_qty with cost_basis=base_avg, then rewrites main position_qty/avg_price/position_amount to the REMAINING subs' own weighted cost. Sub-bins keep selling individually (unchanged). One Shot stops only when nothing is left (no held subs). No-subs case = identical to before (backward compatible).
- Verified: syntax OK, /bots 200, synthetic math (blended 100 vs base_avg 108: OLD trigger 101.25 would dump at loss; NEW trigger 109.35 sells base in profit; subs sell at own 91.12/96.19).
- NEEDS LIVE VALIDATION after deploy (real Binance fills can't be tested in preview).

## 2026-12-06 (cont-21): One Shot sirf BASE calls tak — SBM active hone par block
- User req: One Shot sirf upar ke average (base) calls tak kaam kare. Agar Sub-Bin Mode start ho gaya hai to One Shot block ho aur message dikhe.
- Fix (server.py set_bot_mode /bots/{symbol}/mode): tmode=="oneshot" par guard — agar sub_positions non-empty OR margin_call_count >= sub_position_start, to HTTP 409 with Hindi message "Aap abhi One Shot nahi kar sakte — is bot ka Sub-Bin Mode start ho chuka hai. One Shot sirf base (average) calls tak hi kaam karta hai." Cycle mode hamesha allowed.
- Frontend: Trades.jsx ke dono handlers (switchMode line ~319, main-card handleAction line ~696) already e.response.data.detail toast mein dikhate hain — no UI change needed.
- Verified via real endpoint: SBM-active throwaway bot -> 409 msg; base-only bot -> 200; cycle -> 200. Test bots DB se cleanup kiye.

## 2026-12-06 (cont-22): One Shot button disable + locked note (frontend)
- Trades.jsx main card: naya flag oneShotLocked = (mode!='oneshot') && (sub_positions.length>0 OR margin_call_count>=sub_position_start) — backend guard se exact match.
- One Shot button locked hone par: gray (opacity 0.45, cursor not-allowed), Lock icon (lucide) dikhata hai, click par confirm modal nahi kholta — sirf toast "Sub-Bin Mode active hai — One Shot sirf base (average) calls tak hi kaam karta hai."
- Button grid ke neeche chhota note (data-testid bot-oneshot-locked-note-{symbol}): "Sub-Bin Mode active — One Shot sirf base calls tak. Abhi locked hai."
- Verified via screenshot (throwaway ZZZLOCK bot seeded+deleted): locked bot -> gray button + note + toast + no modal; non-SBM bot (ZEC) -> One Shot normal/clickable.

## 2026-12-06 (cont-23): Base average = Entry..C3 only (sub_position_start 5 -> 4)
- User: average sirf Entry,C1,C2,C3 (4 calls) hona chahiye; C4 se aage sab independent sub-bin ("C3 ke baad saara sub-bin").
- Change: SUB_POSITION_START env default 5->4; BotConfigIn.sub_position_start 5->4; DEFAULT_BOT_CFG 5->4; config-save clamp `or 5`->`or 4`.
- Sub creation rule unchanged (call_num >= sub_position_start). Ab C4 (call_num=4) >= 4 => sub-bin; C3 (3<4) => base. Base = Entry+C1+C2+C3.
- Migration sub_start_4_v1 (startup): sab bots jinke sub_position_start 5/None/missing the -> 4. Verified: 71/71 bots ab start=4, backend clean restart, /bots 200.
- Sirf FUTURE safety-order classification affect karta hai; already-held calls jahan hain wahin rehte hain.
- NOTE: preview only — user ko apne server par deploy karna hoga (git pull + build + restart).

## 2026-12-06 (cont-24): Fix — base (initial) card P&L % was identical across cards
- Bug (user screenshot): Entry/C1/C2/C3 cards sab same % (-8.87%) dikha rahe the jabki alag price par bought. Cause: LevelCard base (non-beam) pnlPct = (curPx/baseAvg − 1) used SHARED baseAvg for all base cards; pnl$ was proportional share.
- Fix (Trades.jsx LevelCard ~line 342): base AUR beam dono ab OWN entry use karte hain — pnl=(curPx−entry)*qty, pnlPct=(curPx/entry−1)*100. Har card apni buy price ke hisaab se, $ aur % sign/colour consistent.
- SBM "TOTAL P&L · ALL CALLS" engine-based hi rakha (qty*(curPx−avg)) = authoritative whole-position (exchange se match). Per-card sum isse differ kar sakta hai (recycling/engine-avg drift) — existing comment me documented.
- Verified screenshot (ZEC running SBM modal, live $827.49): Entry($833.46) -$0.21 (-0.72%) red; C1($816.79) +$0.39 (+1.31%) green — ab alag aur consistent. Frontend clean compile.
- NOTE: preview only — user ko server par deploy karna hoga.

## 2026-12-06 (cont-25): Fix — SBM "TOTAL P&L · ALL CALLS" now reconciles with cards (real fills)
- Bug (user HYPE screenshot): top TOTAL -$0.76 (loss) but cards summed to +$0.14 (profit). Root: top used engine qty*(curPx−avg); engine avg_price ($62.21) had DRIFTED ABOVE all real buy fills (max $62.05) after recycle cycles → false extra loss. Impossible for an average to exceed max fill → proof of drift.
- Fix (Trades.jsx SBMModal): TOTAL P&L now = SUM of per-card P&L using REAL executed fills (initFilled base + _subFilled held subs), each at its OWN buy price. allFilledPnl + allFilledCost; falls back to engine value only if no fills reconstructed. "Average (All)" display now uses real-fills initAvg (not engine baseAvg).
- Verified (ZEC SBM, live ~$823): Average(All) $825.04 (real, was $839.50 drift); Entry -$0.36, C1 +$0.25 → TOTAL -$0.11 = exact sum of cards. Reconciles.
- KNOWN FOLLOW-UP: main bot card "Floating P&L" (Trades.jsx line 648 `qty*live − qty*avg`) still uses engine avg (can drift) — may differ from SBM total. Not changed (avoids re-introducing the rejected "Net all" pattern); align only on user request or by fixing engine avg_price drift at source.
- NOTE: preview only — user must deploy to his server.

## 2026-12-07 (cont-26): One Shot locked note Hindi -> English
- User wanted the Sub-Bin Mode locked note in English. Changed 3 strings:
  - Trades.jsx card note: "Sub-Bin Mode active — One Shot works on base calls only. Locked for now."
  - Trades.jsx toast: "Sub-Bin Mode is active — One Shot works on base (average) calls only."
  - server.py set_bot_mode 409: "One Shot isn't available right now — this bot's Sub-Bin Mode is active. One Shot works on base (average) calls only."
- Backend syntax OK, frontend clean compile. Preview only — needs deploy.

## 2026-12-07 (cont-27): Main card ↔ SBM total now ALWAYS match (both engine-based)
- User: main card P&L (minus) ≠ SBM "TOTAL P&L ALL CALLS". Root: cont-25 made SBM total use reconstructed fills while main card used engine qty*(live-avg) → mismatch.
- Investigated: reconstruction OVERCOUNTS held qty for recycled bots (ZEC reconstructed 0.1506 vs engine position_qty 0.1288) → reconstruction-based total unreliable. Engine position_qty matches the exchange.
- Decision: BOTH main card AND SBM header use engine-based floating = position_qty*(live-avg). Reverted cont-25 (SBM total back to engine; "Average (All)" back to baseAvg; removed allFilled computation). Reverted this-turn's held_qty/held_cost backend+frontend additions.
- Per-card cards KEEP own-entry P&L (cont-24) as indicative-per-buy; their sum can differ from the total due to recycling (documented in code comment).
- Verified (ZEC SBM): TOTAL -$0.37 engine-based; main card uses identical formula+inputs → matches. Backend syntax OK.
- KNOWN DEEPER ISSUE (unchanged): engine avg_price can drift in some bots (e.g. HYPE avg > max fill) — needs real production-data lot-level debugging to fix at source. Not resolvable in preview.

## 2026-12-07 (cont-28): Sub-bins fully independent — NOT blended into main position's "Average All"
- Dev instruction: positions after Initial Safety Orders must NOT blend into the main position's average entry ("Average All"); each sub-bin fully independent (own entry/size/TP); sub profit realizes separately without affecting main.
- Already done previously: independent sub entry/size/TP cards, independent sub sells (own entry+TP), base-only whole-TP (cont-20).
- This turn (display layer, NO money-core change): 
  - Main card (BotRow) Floating P&L -> BASE ONLY: strip holding subs from blended qty/avg -> baseQtyM*(live)-baseCostM.
  - SBM header: "Total P&L all calls" -> split into "MAIN POSITION P&L · base calls" (basePortion = base-only) + separate "SUB-BINS P&L · N independent" line (sum of sub own-entry P&L). Main card == SBM main position (same base-only formula).
  - "Average (All)" already base-only (baseAvg = (qty*avg − subCost)/baseQty) — subs excluded.
- Verified (seeded LTCUSDT: base 2@95, subs @88/@85, blended avg 90.75, live 35.62): Average(All)=$95.00 (base-only, NOT 90.75); Main P&L -$118.76 (base); Sub-Bins P&L -$101.76 (separate). Math correct. Frontend clean compile. Test bot deleted.
- NOTE: internal engine still holds all coins in position_qty for exchange reconciliation; separation is at base-vs-sub accounting/display. Preview only — user must deploy.
