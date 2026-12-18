## 2026-12-18 — FIX: inversion STILL on prod v3 — flat upper call slipped the guard (v4)
- Report (user, prod v3 live): ZEC C15 $679.60 ABOVE C14 $672.90 (C15 recycled 1x). Rule restated: a lower call must ALWAYS reference the upper call's entry, even if the upper is flat and no matter how many times either profits.
- ROOT CAUSE: `_below_all_uppers` only counted uppers with `state=="holding"`. Between recycles an upper call (C14) is briefly FLAT; it was then EXCLUDED, so a deeper call (C15) could re-buy above it. Also `_eff_entry` for a flat sub returned `entry0` (possibly stale-HIGH original) instead of its last actual entry.
- FIX: (1) `_eff_entry` now returns `buy_price or entry0` (most recent actual entry; buy_price is retained when a sub goes flat) — tight reference even for recycled-down calls. (2) `_below_all_uppers` now checks EVERY sub with a smaller call number, HELD OR FLAT (removed the holding filter). The upper call's entry is never lost. Sim confirmed: C15 @679.60 now BLOCKED (floor = C14's 672.90 even while C14 flat); @660 allowed.
- APP_BUILD bumped to `2026-12-18-inversion-allUppers-flat-v4`.
- STATUS: compiles + restarts clean, preview /api/version = v4. Needs prod deploy; verify with curl .../api/version == ...v4.


## 2026-12-17 — DIAGNOSIS: production (tradeskill.in) is NOT running the latest code + added /api/version marker
- Recurring report: inversions (e.g. SOL C6 $57.0970 above C5 $57.0560 at ~0.07% drop) keep appearing on prod despite repeated inversion fixes.
- EVIDENCE (curled prod directly): `/api/bots/.../retick` → 401 (exists, so an OLD deploy happened), but `/api/market/stats/SOLUSDT` → 0.69s (the cache fix makes it ~0.1s, so NOT deployed) and `/api/version` → 404. Conclusion: prod is running code from BEFORE the latest fixes — the `_eff_entry` + `_below_all_uppers` inversion guards are NOT live, which fully explains the persisting inversions.
- ADDED: `APP_BUILD = "2026-12-17-inversion-belowAllUppers-v3"` + `GET /api/version` so deploy can be verified objectively (curl prod /api/version and compare to preview). Preview returns v3; prod returns 404 until deployed.
- ACTION FOR USER: deploy requires BOTH (1) "Save to GitHub" in Emergent (push preview→repo) and (2) on VPS `git pull && yarn build && systemctl restart tradeskill-backend && nginx reload`. Skipping step 1 means git pull fetches nothing new — likely why fixes never reached prod. Verify with `curl https://tradeskill.in/api/version` → must show v3.
- STATUS: version endpoint compiles + restarts clean (preview shows v3).


## 2026-12-17 — FIX: re-buy inversion gap — immediate-neighbour fallback to stale ceiling
- Report (user): a deeper sub booked profit twice, then RE-BOUGHT above its upper call (prod ZEC: C13 $649.39, C14 $660.15 — C14 above C13). Active recycling, not legacy.
- ROOT CAUSE: the sub re-buy guard computed `_below_upper` only from the IMMEDIATE upper call (`call == sp_call-1`). When that call was flat/sold/absent from sub_positions at that tick, `_upper_entry` fell back to the sub's stored `ceiling` (a stale, higher band-top) — so `_below_upper` passed even though the price was above a shallower held sub → inversion despite the earlier `_eff_entry` fix.
- FIX (`_bot_tick` re-buy block): added `_below_all_uppers` — the re-buy price must be strictly below the CURRENT entry (`_eff_entry`) of EVERY held sub with a smaller call number, not just the immediate neighbour. Added to the re-buy condition alongside `_below_upper`/`_above_lower`/`_below_base`/`_dropped_enough`. Inversion is now impossible regardless of whether the immediate neighbour is present; if the condition can't be met the sub simply waits (safe).
- NOTE: existing inverted subs don't auto-repair (sell at own TP or manual SELL NOW). Requires prod deploy to take effect.
- STATUS: compiles + restarts clean, health 200.


## 2026-12-16 — FIX+PERF: dead SBM action buttons wired + faster trade actions (smoothness pass)
- Report (user): manual SELL on the trade card doesn't take action, spinner just spins; wants instant action end-to-end.
- CRITICAL BUG FOUND: in Trades.jsx SBM LevelCard, the SELL NOW / CYCLE / ONE SHOT buttons all had empty `onClick={() => {}}` — they did NOTHING. That is why manual sell never acted.
- FIXES (Trades.jsx): SELL NOW → `sellSub(lv.real_call)` (level dict uses `real_call`, not `call`); CYCLE → `switchMode("cycle")`; ONE SHOT → `switchMode("oneshot")`. sellSub now also optimistically drops the sold card from `sub_positions_detail` instantly, then background-refreshes.
- PERF (server.py Hyperliquid order path `_execute_hyperliquid_real` / `get_user_hyperliquid`): (1) SELL no longer calls `_hl_price`/all_mids (unneeded for a market sell) — one less round-trip; (2) BUY price fetch moved into `run_in_threadpool` so the blocking SDK call never freezes the event loop; (3) reuse cached public `_hl_public_info(net)` instead of constructing a new Info per trade (avoids meta re-fetch).
- Verified: frontend compiles (warnings only), backend health 200, login page loads clean+fast. Could NOT live-test a real SELL in preview (admin account has no held subs, no HL keys) — user to verify on prod.
- STATUS: needs prod deploy.


## 2026-12-16 — PERF: market price/stats endpoints served from warm cache (UI smoothness)
- Report (user): app feels slow again, wants everything fast/smooth.
- Finding: `/market/stats/{symbol}` and `/market/ticker/{symbol}` did a fresh Binance round-trip on every call (~0.8s each) — these are on the UI hot path (Live Position page, price displays), so every screen waited ~0.8s on Binance. (Preview DB: 68 bots, 1 running; API `/bots` already fast at 0.26s.)
- FIX (server.py): both endpoints now serve from the shared `_TICKER_ALL` warm cache (refreshed every ~3s by price_warmer_loop), with a direct Binance fetch only as fallback when a symbol isn't cached. Measured: /market/stats 0.80s → 0.12s, /market/ticker ~0.8s → 0.15s. Also REDUCES backend Binance load (no per-request calls).
- Engine stays at 3s; websocket live price unchanged; polling intervals unchanged (TradingPair 8s, Trades 30s).
- STATUS: compiles + restarts clean, timings verified. Needs prod deploy. Step 1 of perf pass; further per-screen optimization on request.


## 2026-12-16 — FIX: "Retrying: Exchange busy (rate limit)" banner stuck for 2 days
- Report (user): the transient rate-limit banner has shown continuously for 2 days on NEAR even though trades resumed (18 buys / 10 sells) and balance is fine (420.84 USDC). It should clear once the limit lifts.
- ROOT CAUSE: `last_trade_error` holding a transient 429/busy message was only cleared on a FIRST-buy success. Established bots only do sub buys/sells (which didn't clear it), and there was no time-based expiry — so a momentary rate-limit error sat forever.
- FIX (`_bot_tick`, top): transient errors (rate limit / busy / retrying / timeout / engine error / 429) now auto-expire once `last_error_at` is older than 45s. If the limit is still active, the next failed attempt re-sets it; once it stops, the banner clears within 45s. Runs every tick, before the insufficient-balance self-clear.
- STATUS: compiles + restarts clean, health 200. Needs prod deploy; the currently-stuck banner clears ~45s after deploy (its last_error_at is already old).


## 2026-12-16 — FIX: ladder inversion STILL happening after deploy — re-buy used entry0 not current price
- Report (user, NEAR, prod): C4 $2.2652, C5 $2.2731 (C5 deeper but ABOVE C4), C6 $2.2185. Values change over time → active recycling keeps re-inverting even after the earlier inversion-guard deploy.
- ROOT CAUSE: in the sub re-buy block, `_upper_entry` (and `_lower_entry`) were computed from the neighbour's `entry0` (ORIGINAL entry) via `float(_o.get("entry0") or _o.get("buy_price"))`. When the upper call (C4) recycled DOWN, its `entry0` stayed high ($2.30) while its current `buy_price` dropped ($2.2652). `_below_upper = price < entry0` then passed for C5 at $2.2731 even though that is ABOVE C4's CURRENT entry → inversion. entry0-based guard was too loose.
- FIX (`_bot_tick` sub block): added `_eff_entry(_o)` = the neighbour's CURRENT `buy_price` when it is state=="holding" with qty>0, else its `entry0`. Both `_upper_entry` and `_lower_entry` now use it. So a re-buy must sit strictly below where the call above is holding RIGHT NOW, and strictly above where the call below is holding now — inversion is impossible on any recycle, either direction. Matches the rule: each call drop% below the upper call's current entry, regardless of profit count. New-sub path already used current min-held via `_dca_anchor_price`, so unchanged.
- NOTE: existing inverted subs won't auto-repair — they sell at their own TP or can be closed manually.
- STATUS: compiles + restarts clean, health 200. Needs prod deploy.


## 2026-12-15 — FIX: one account's bot silently stopped buying (swallowed tick crash)
- Report (user): one account's ZEC bot hasn't bought since yesterday despite $1000+ balance, RUNNING status, and many 4% up/down swings. A DIFFERENT account with the SAME config/rules buys fine → account/state-specific, not a rule bug.
- ROOT CAUSE (via troubleshoot_agent RCA): `bot_engine_loop` runs `asyncio.gather(..., return_exceptions=True)` and never inspects results — ANY exception inside `_bot_tick` was swallowed with NO log. If one bot's `sub_positions` had a malformed numeric field (e.g. "" or a string in qty/tp_pct/buy_price), the sub-block (which runs BEFORE the DCA buy block) threw every tick → that single bot silently never ticked → no buys, while clean-data bots kept working.
- FIX 1 (`_bot_tick`): sanitize every sub numeric field (qty, buy_price, entry0, amount, tp_pct, tp_price, peak, ceiling, reentry_low, cycles) up front via `_safe_f` → a bad document value can no longer crash the tick.
- FIX 2 (`_tick_guarded`): wrap `_bot_tick` in try/except — log the crash with symbol+user+traceback, and surface "Engine error: ..." on the bot card. Tick failures are no longer invisible.
- STATUS: compiles + restarts clean, health 200. Needs prod deploy. After deploy the stuck bot resumes; any future crash now shows its exact error on the card/log.


## 2026-12-15 — FIX: next-call "Processing" card didn't appear even though drop target was hit
- Report (user, ZEC): price $612, C11 trigger $618.32 (ladder showed "C11 −1.02% below"), so C11's drop target was hit — but the spinning "Processing" card for C11 never appeared in the SBM breakdown.
- ROOT CAUSE: `_armed_next` (drives the Processing card) required the engine's stored `dca_bottom_price` (trough) to be > 0. If the engine hadn't persisted the trough yet (tick timing, or after a reset-on-buy), the card stayed hidden even though the live price was already below the drop target.
- FIX (`_sub_position_breakdown`): arm the card from the LIVE price too, not just the stored trough. `_hit_target = trough<=drop_tgt OR current_price<=drop_tgt`; `_buy_trigger` now bounces off `_eff_low = trough or current_price`. So the Processing card appears the instant price crosses the next call's drop target, independent of engine trough persistence. No inversion possible (cur ≤ drop_tgt = deepest×(1−drop%), so buy_trigger stays below the deepest held sub).
- STATUS: compiles + restarts clean. Needs prod deploy. With balance now funded, C11 will also actually BUY on the next 0.2% green bounce.


## 2026-12-15 — FEATURE: "Re-check now" refresh button on the Sub-Beam card
- Request (user): add a refresh icon at the top of the SBM card view; if the drop target was hit and a 0.2% green bounce formed but no buy happened (something missed), tapping it should make the bot re-check immediately and catch up. Keep the bot fast/automatic for all calls to C50, any profit count.
- BACKEND: new `POST /api/bots/{symbol}/retick` — runs exactly one `_bot_tick(bot)` on demand (same engine logic), only when status=running; returns {ok, ran, reason}. 401-protected (verified).
- FRONTEND (`SBMModal`): refresh icon (RefreshCw) in the header next to close. Taps → POST retick → toast ("Bot re-checked — caught up on any missed buy/sell" / "Bot is not running") → reloads detail. Spins while busy. testid `sbm-retick`.
- STATUS: backend compiles + restarts clean, route returns 401 without auth; frontend compiles. Needs prod deploy.


## 2026-12-15 — PERF: bot engine made ~3x faster (10s → 3s) without raising Binance/429 load
- Request (user): "bot ko bahut fast karo taaki jo command diya gaya hai proper flow kare".
- Problem: engine ticked every 10s AND called Binance `fetch_price(symbol)` directly per-bot per-tick, so just lowering the interval would multiply per-bot Binance calls and risk 429s.
- CHANGES (server.py):
  1. `_bot_tick`: `fetch_price(symbol)` → `fetch_price_cached(symbol, ttl=3.0)` — reads from the shared warm all-tickers cache (`_TICKER_ALL`) instead of a per-bot Binance round-trip.
  2. `price_warmer_loop`: refresh interval 25s → 3s (one `/ticker/24hr` all-symbols call per 3s, weight-safe ~well under Binance 6000/min).
  3. `bot_engine_loop`: tick interval 10s → 3s.
- VERIFIED (preview logs): after cold start, per-symbol `ticker/price?symbol=…` calls STOP; only the warmer's single `ticker/24hr` remains (~every 3s). So triggers now react in ~3s with LOWER Binance load than before.
- NOTE: kept at 3s (not 1s) on purpose — order-placement calls on Hyperliquid would start hitting 429 rate-limits below ~3s. 3s is the fast+safe sweet spot for a DCA bot.
- STATUS: compiles + restarts clean; engine + warmer running. Needs prod deploy.


## 2026-12-15 — FIX: "Insufficient balance" banner stuck after deposit (first-buy case) + latency explained
- Report (user): first_buy $15, had ~$14, deposited $1 → still shows "Next order on hold: Insufficient balance — needs $15.00, you have $3.84…". Banner never clears after top-up. Also suspects engine latency caused a missed buy (TP 1.2% armed at 1.3%).
- ROOT CAUSE (stuck banner): a FIRST-buy insufficient-balance error set `status=stopped` (treated as permanent). A stopped bot's tick never runs again, so the self-clear block (which reads the live balance and clears the banner once funded) never fired → banner stuck forever even after deposit.
- FIX 1 (`_bot_tick` first-buy error handler): insufficient balance is NO LONGER permanent — the bot stays RUNNING, retries each tick, and the self-clear wipes the banner (and the buy fires) the moment the deposit lands. Only pair-not-available / unsupported still stop the bot.
- FIX 2 (self-clear threshold): `_next_amt` now = `first_buy` when position_qty<=0 (first buy uses exactly the set amount, no multiplier), else `first_buy × multiplier`. So the banner clears at the correct amount.
- NOTE: bots ALREADY stopped in prod with the stuck banner need a one-time restart (CYCLE) after deploy; new cases auto-recover.
- LATENCY: engine ticks every 10s (DCA bot, by design — not HFT). This only shifts the observed trigger price by a few seconds (1.2%→1.3%), it does NOT skip buys/sells (profit-lock still books on pullback). ZEC's non-buy was balance, not latency. Interval left at 10s to avoid worsening Hyperliquid 429 rate-limits.
- STATUS: compiles + restarts clean. Needs prod deploy.


## 2026-12-15 — ZEC deep call (C11) didn't buy — diagnosed + added balance-short visibility
- Report (user): ZEC fell to ~$604 an hour ago, drop% = 2.2% on every call, but the next sub (C11) did NOT buy. Account was at C9/C10 depth; shallower-depth coins (C4/C5/C6) DID buy. User wants confirmation the bot works on ALL calls C4→C50.
- DIAGNOSIS (logic is correct): engine next_buy = deepest-held (C10 $632.23) × (1 − 2.2%) = $618.32 — EXACTLY matches the ladder's C11 trigger. Price $604 < $618.32 → trough arms → 0.2% bounce → fires. mc_limit (>18 per ladder) is not the cap; inversion guard passes ($608 < $632). The ONLY gate that stops it is the balance guard in `_execute_hyperliquid_real`: the full $25 couldn't be covered, so the bot SKIPS (never buys a smaller/dust lot — the user's own rule). Deep ladder = more money already deployed = less balance left, which is why C10-depth skipped while C4/C5-depth coins still bought.
- CHANGE (visibility only — no logic change): `_sub_position_breakdown` now detects an insufficient-balance error on the armed next-call and sets `balance_blocked`/`block_reason` on the pending "Processing" card. Frontend LevelCard shows an amber "Ready to buy — but balance short · needs $X · add funds, buys on next green bounce" instead of the normal blue waiting note. So the user sees WHY a specific call hasn't bought.
- STATUS: backend + frontend compile clean. Needs prod deploy. When funds are added, the armed call buys automatically on the next bounce (bot stays RUNNING on deep-call balance errors, does not stop).


## 2026-12-13 — FIX: ladder INVERSION — a deeper sub bought ABOVE the sub above it (real loss)
- Report (user, prod screenshot): C4 was @ $47,750, then C4 recycled DOWN to $47,738 while C5 sat @ $47,750 — so C5 (deeper call) ended up ABOVE C4 (shallower). Deep sub above shallow sub = inverted ladder = guaranteed loss. User: "galat rule ke karan buy kar liya, drop% ne nuksan kiya."
- ROOT CAUSES (two paths):
  1. Re-buy path (`_bot_tick`, ~line 4337): `_above_lower` had an escape `(_lower_entry >= _upper_entry)` that let an UPPER sub (C4) recycle DOWN past a HELD lower sub (C5). Removed the escape — now an upper sub can NEVER re-buy at/below a held lower sub's entry; it just waits (safe).
  2. New-sub DCA creation path (~line 4527): had NO inversion guard. Added `price < _dca_anchor_price(bot)` (deepest held entry) as a hard precondition — a new deeper call can never open at/above the call directly above it, regardless of how shallow the trough/bounce was.
- NOTE: guards prevent NEW inversions. Any already-inverted sub currently open in prod won't auto-repair — it will sell at its own TP or can be closed manually.
- STATUS: compiles + restarts clean. Needs prod deploy.


## 2026-12-13 — FIX: next-sub "Processing" card appeared too early with a wrong (inverted) buy price
- Report (user, prod): C4 held @ $47,750, drop% = 1.7%. The C5 "Processing" card showed "Buys ≈ $47,760.19" — ABOVE C4 (ladder inversion) and appeared before price actually dropped 1.7%. User's rule: C5 card must open only when price falls 1.7% below C4 (≈ $46,938), then buy on the 0.2% green bounce.
- ROOT CAUSE: `_armed_next` (drives the "Processing" card + armed_buy) was `trough > 0` only. A stale/shallow `dca_bottom_price` (≈0.18% below C4) made it fire early; buy_trigger = trough×(1+cb%) then landed above C4.
- FIX (server.py `_sub_position_breakdown`): `_armed_next` now also requires the trough to have genuinely reached the drop target: `_trough <= _anchor × (1 − drop_at(next_call)%)` where `_anchor` = deepest currently-held sub entry (fallback last_buy_price). So the card only appears once price truly dropped the configured % below the deepest held position, and the shown buy price is always below it (no inversion).
- STATUS: compiles + restarts clean. Needs prod deploy. Expected for the reported case: card opens near $46,938 trough, buys ≈ $47,032 after the 0.2% bounce.


## 2026-12-13 — FIX: NEAR (and other 'O'-bridged coins) wrongly rejected as "not listed on Hyperliquid spot"
- Report (user): Hyperliquid app shows NEAR/USDC spot, but starting a NEAR bot errored "NEAR is not listed on Hyperliquid spot."
- ROOT CAUSE: queried HL spotMeta — NEAR's spot token name is **ONEAR** (pair ONEAR/USDC @496), displayed as "NEAR". The resolver `_hl_candidate_names` only tried base + Unit-bridged "U"+base (e.g. USOL, UZEC) — it did NOT try the "O" bridge prefix, so ONEAR never matched → "not listed".
- FIX (server.py `_hl_candidate_names`): candidates now include `"O" + base` alongside `base` and `"U" + base`.
- VERIFY (live HL public info): NEARUSDT→ONEAR @496, NEARUSDC→ONEAR @496, SOLUSDT→USOL @156, ZECUSDT→UZEC @272, HYPEUSDT→HYPE @107 — all resolve correctly.
- STATUS: compiles + restarts clean, resolver verified against live Hyperliquid. Needs prod deploy for NEAR to be startable there.


## 2026-12-12 — FEATURE: proactive "too small to sell" notice on dust sub-bins (Hyperliquid <$10)
- Report (user, ZEC C4 screenshot): C4 hit its TP (+2.97% > +1.2%) but its value is only ~$9.2 (0.0127 ZEC) — below Hyperliquid's $10 min. It wasn't selling and showed NO notice (unlike HYPE which showed the exchange-reject error). User wants a clear notice that the lot is too small so they know it's the EXCHANGE limit, not their fault.
- Why HYPE showed it but C4 didn't: the red "Sell blocked" only appears AFTER a sell is attempted (HYPE had pulled back and tried; C4 was still riding the peak, no attempt yet).
- ADDED (server.py `_sub_position_breakdown`, held-sub cards): `value_usdt` (qty×price), `below_min_order` (true when exchange==hyperliquid and 0 < value < HL_MIN_ORDER_USDC), `min_order_usdc`, `tp_hit`. `_is_hl` flag added at top.
- ADDED (Trades.jsx LevelCard): amber notice on a filled sub when `below_min_order` and no block_reason: "Target hit — but too small to sell · This lot is only $X — below the exchange minimum of $10 · the exchange rejects the sell (not an app error) · it will sell automatically once value rises above $10." testid `sbm-below-min-{level}`.
- Combined with the earlier profit-lock change (sells every tick once armed+pullback+profit), a dust sub now: shows the amber notice proactively (TP hit), and the red "Sell blocked — exchange reject: min 10 USDC" when it actually attempts.
- STATUS: backend + frontend compile/restart clean. Needs prod deploy to see live on C4.


## 2026-12-12 — CHANGE: profit-lock on the way down (TP hit → sell on pullback, don't hold into a drop)
- Request (user): when TP (1.2%) is hit and price then falls, the bot sometimes did NOT sell, so the profit was missed when price kept dropping. User wants: once TP is hit, if price pulls back (0.2%), SELL and lock at least ~1% — never miss the profit; still never sell at a loss.
- Previous behaviour: sell fired only when `price <= pullback_trigger AND price >= profit_floor` (floor = cost + (tp−callback)%). On a FAST drop that gapped below the floor in one tick, the floor condition blocked the sell → the bot HELD and waited for recovery → profit missed.
- CHANGE (server.py `_bot_tick`):
  - SUB sell (line ~4229): `want_sell = price <= pull and price > sp_entry` (was `>= profit_floor`).
  - BASE sell (line ~4436): `price <= pullback_trigger and price > base_avg` (was `>= base_floor`; removed the base_floor var).
  - Net: once TP is armed, the bot sells on the callback pullback as long as price is still above its own cost — locking profit even on a fast drop. If price has fallen to/below cost, it does NOT sell here (no loss); the disarm/DCA/recycle logic takes over. Normal pullbacks still book ≈ (tp−callback)% ≈ 1%.
- Display note: the "about to sell" banner still uses the old profit-floor zone for `trailing` (slightly conservative) — cosmetic only, engine is authoritative.
- STATUS: compiles + restarts clean. Engine condition change verified by reasoning; needs prod deploy + live observation.


## 2026-12-12 — FEATURE: same "Processing / ready-to-buy" card for SUB-BINS (C5+), not just base
- Request (user): the per-call "Processing" rule must also apply to sub-bins — e.g. C4 held, price drops the configured drop% below C4 → a NEW C5 card should appear, spin (processing) and show the ready-to-buy popup, then buy on the green bounce. Same loop for every sub.
- Gap: the SBM breakdown only rendered cards for ACTIVELY-HELD subs; the next (not-yet-bought) sub had no card, so "Processing" couldn't show for C5+.
- FIX (server.py `_sub_position_breakdown`):
  - Added armed-buy vars (`_trough` = dca_bottom_price, `_buy_cb`, `_armed_next` = trough>0 & mc_count<mc_limit, `_buy_trigger` = trough×(1+cb%), `_next_call` = mc_count+1).
  - Base pending levels now carry `armed_buy`/`buy_trigger` when they are the armed next call.
  - After the held-sub loop, when armed AND the next call is a sub (`_next_call >= sbm_start`), append a PENDING next-sub card at the end of the ladder: `filled:false, is_subbeam:true, sub_state:"processing", armed_buy:true, buy_trigger, entry_price≈buy_trigger, projected tp`.
- FIX (Trades.jsx LevelCard): `isNextArmed` now reads the backend `lv.armed_buy` flag (and `lv.buy_trigger`) instead of recomputing level math — so it lights up for BOTH base and sub next-calls. "PROCESSING" status, spinning RefreshCw, blue border, ready-to-buy note.
- STATUS: backend + frontend compile/restart clean (last 4 webpack compiles all "compiled with 23 warnings", no errors). Couldn't get authenticated visual in preview (test login 401 / route harness). Needs prod deploy to see the C5 Processing card live when a sub is armed.


## 2026-12-12 — FIX `)}` leak + MOVE "ready to buy" from main card to per-call SBM card
- Report (user screenshot): BTC/USDT main card showed a broken "Next order on hold:" banner with a literal `)}` leaking below it. Also: user does NOT want the buy-ready indicator on the MAIN trade card — wants it in the SBM view as the next call's own card showing "Processing" (not "Pending") + the ready-to-buy note inside that card.
- ROOT CAUSE of `)}`: the earlier main-card buy-banner edit accidentally dropped the error banner's opening conditional `{(bot.last_trade_error || bot.stop_reason) && (`, leaving an orphan `)}` that rendered as text.
- FIXES (Trades.jsx):
  1. Restored the error banner's conditional wrapper (kills the `)}` leak).
  2. REMOVED the buy-armed banner from the main trade card (per user).
  3. REMOVED the SBM-modal header buy-armed banner.
  4. Added to LevelCard (per-call): when a card is the NEXT call (`lv.level === margin_call_count + 1`, not filled) and the bot is armed (`dca_armed` + `dca_bottom_price > 0`), it now shows status "PROCESSING" + "Processing" with a spinning icon and a blue "Ready to buy — drop target hit ✓ · waiting for X% green bounce · buys ≈ $Y" note inside the card. Blue accent border. testid `sbm-buy-armed-{level}`.
- VERIFY: frontend compiles clean (only source-map warnings); DOM has NO stray `)}` (has_stray_brace:False via inner_text). Could not get an authenticated visual (preview test login 401 / route harness issue) — change is additive, guarded, and webpack-valid. Needs prod deploy to see live on a bot that is armed on a base call (Entry→C1/C2/C3). Sub-phase next-call (C4+) shows the per-card note only once that sub card exists.


## 2026-12-12 — FEATURE: "Ready to buy" banner (buy-side mirror of the profit-lock banner)
- Request (user): just like the sell side shows "target hit — about to sell on a 0.2% red pullback", the BUY side should show a banner when price hits the next call's drop% level: the bot must NOT buy instantly, it should display "ready to buy — waiting for the 0.2% green bounce", so the user knows the drop target was hit and a buy fires on the green signal.
- Engine already behaves this way (trough tracking + recover_trigger = trough×(1+buy_in_callback%)); this was purely a missing DISPLAY surface. No engine change.
- IMPLEMENTATION (Trades.jsx, display-only):
  1. Main trade card: new blue banner (TrendingDown icon) shown when `dca_bottom_price > 0 && margin_call_count < margin_call_limit`. Reads raw fields from the /bots list (returns raw bot docs). Shows next call label (Entry/C{n}), the tracked low, and "buys ≈ low×(1+buy_in_callback%)". testid `bot-buy-armed-{symbol}`.
  2. SBM modal: same banner after the Sub-Beans P&L row, driven by detail-endpoint `dca_armed` + `dca_recover_trigger_price`. testid `sbm-buy-armed`.
  - Added `TrendingDown` to the lucide-react import.
- STATUS: frontend compiles clean (source-map warnings only). Banner is conditional + fully guarded (won't render/crash when not armed). Needs prod deploy to see live; appears whenever a bot is tracking the trough waiting for the green bounce.


## 2026-12-12 — FIX: sub-bin (C4) never re-buys after all subs close (stale anchor)
- Report (user, prod): ZEC bot, 0/17 active subs, live $730.13, base C3 entry $746.18 (price ~2.1% below C3, >configured 1.6% drop). No sub re-bought even though drop% was met and a ~0.2% green bounce was forming. User: after subs close in profit, C4 must re-buy off C3's entry − drop% + 0.2% green bounce.
- ROOT CAUSE: `_dca_anchor_price(bot)` anchors the next safety/sub order on the DEEPEST HELD sub when subs exist, but when NO subs are held it falls back to `last_buy_price` → which is left pointing at a sub that already CLOSED (deeper than C3). So next_buy was computed far too low; price never reached that stale level → C4 never re-bought.
- FIX (server.py `_bot_tick`, inside the base-reconstruction block): when `not _hold_subs` (no sub-bins held), override `next_buy` to anchor on the DEEPEST BASE fill (min of reconstructed Entry..C{start-1} = C3 entry) × (1 − next drop%). When subs ARE held, behaviour unchanged (still anchors on deepest held sub). No regression during base-building (deepest base == last base buy there).
- Effect for the reported case: next_buy = 746.18 × (1−1.6%) = $734.24; price $730.13 < $734.24 → trough tracking; fires on +0.2% bounce above trough (~$728.87 → ~$730.33).
- STATUS: compiles + restarts clean. Diagnosis is production-state-based (can't read prod DB from here); fix makes the anchor deterministic on C3 per the user's rule. Needs prod deploy + live confirm. Display-side next_buy in /bots detail still uses _dca_anchor_price fallback (cosmetic; engine is authoritative).


## 2026-12-12 — FIX: stale "insufficient balance / next order on hold" banner after deposit
- Report (user screenshot): after depositing fresh funds (71.01 USDC available), the HYPE/USDT card STILL showed "Next order on hold: Insufficient balance for DCA — please deposit or Close position."
- ROOT CAUSE: the banner renders `bot.last_trade_error`, which was only cleared on the NEXT successful trade. After a top-up, the next DCA buy doesn't fire until price hits the trigger, so the scary message lingered even though balance was now fine.
- FIX (server.py `_bot_tick`, near the top): when a bot is parked on a `last_trade_error` containing "insufficient"/"deposit" AND the user has a Hyperliquid account, the tick now re-reads the live HL available USDC/USDT and, if it now covers the next order (first_buy × next call's multiplier), clears `last_trade_error` immediately (within ~10s). Tightly gated — the extra balance read only runs while such an error is present, so ~zero overhead otherwise.
- Matches both the old prod message and the new guard message (both contain "nsufficient").
- STATUS: compiles + restarts clean. NOT live-tested against a real HL deposit scenario (can't reproduce in preview). Needs prod deploy + observe that the banner self-clears shortly after a deposit.


## 2026-12-12 — FIX: stale "about to sell / Smart profit lock" banner (price fell out of zone)
- Report (user screenshot): C6 card showed green banner "Smart trigger ON — target hit · about to sell · Riding peak $744.51 ≈ sells $743.02" while its Live P&L was +$0 (+0.03%) — i.e. price had fallen back to ~$734.8, FAR below the $743.02 sell trigger. C7 (also in profit) showed no banner → looked inconsistent/false.
- ROOT CAUSE: the "about to sell" flag only checked that a peak was stored (`sub_state=="holding" and peak>0`) — it did NOT check the LIVE price. Once a peak armed on a spike, the banner stayed even after price dropped below the profit floor (where the engine correctly HOLDS to protect profit, not sell). So the banner was stale/misleading.
- FIX (both display paths now gate on live price being inside the sell-arming zone = entry+(tp−callback)%, the SAME floor the real sell uses):
  1. Backend `_sub_position_breakdown` (drives the SBM-modal per-sub banner): `trailing` now also requires `current_price >= profit_floor` (falls back to old behavior only when price is unknown/0).
  2. Frontend `Trades.jsx` main-card aggregate "Smart profit lock" banner: the `armed` list now includes Base only if `live >= baseFloor`, and each sub only if `live >= its floor`.
- Engine sell logic itself was already correct (held C6 below floor to avoid a near-breakeven sell) — this was purely a misleading display flag.
- STATUS: backend + frontend compile/restart clean. Logic verified by code reasoning (couldn't reproduce the exact armed-sub state in preview demo data). Needs prod deploy to visually confirm the banner clears when price leaves the zone.


## 2026-12-12 — RULE: never buy below the full configured amount (low-fund dust fix)
- User decision: leave existing dust alone (he will manual-sell when it turns profitable). NO auto bundle/top-up.
- Hard rule requested: a buy must ALWAYS be the full configured order amount. If balance < that amount (even $14 of a $15 order, or $1/$2/$3), the buy must NOT happen — show "insufficient balance" on the card immediately. Applies at whatever the user sets ($15 → never below $15; $20 → never below $20; $100 → never below $100). Problem only hit low-fund users; high-fund (C20) users were fine → confirms partial-buy-on-low-balance was the cause.
- IMPLEMENTATION (server.py `_execute_hyperliquid_real` BUY guard, already covered all buy paths: first_buy, safety orders, sub re-buys — all route here):
  - Pre-buy reads Hyperliquid spot USDC/USDT available (total − hold); if available < requested `amount` (= first_buy × that call's multiplier), it now ALSO writes `last_trade_error` to the bot doc BEFORE raising, so the "Insufficient balance — order NOT placed" message shows on the card for EVERY caller (not just first_buy). No partial/dust order is ever placed.
  - Message: "Insufficient balance — this order needs $X, you have $Y. Order NOT placed (the bot never buys less than your set amount). Please deposit to continue." ("Insufficient" keyword still triggers first_buy's bot-stop logic.)
- NOTE: the $15 minimum is the USER's config (first_buy amount in Trade Settings), not a hardcoded value — the guard enforces whatever full amount is configured.
- STATUS: compiles + restarts clean. NOT live-tested against a real low-balance Hyperliquid order (can't reproduce in preview). Logic is a simple balance≥amount pre-check. Needs prod deploy + observation.


## 2026-12-12 — FIX: Hyperliquid orders splitting into "pieces" + dust (partial fills)
- Report (user, prod tradeskill.in): a single configured order (e.g. $25) sometimes executes as several time-separated buys ($8+$7+$6…) summing to the amount; on Binance it fills in one shot. Also a $8.92 (<$10) "dust" lot formed that Hyperliquid refuses to sell (10 USDC min).
- ROOT CAUSE (confirmed via HL docs): Hyperliquid has NO native market order. SDK `market_open()` sends an IOC limit order capped at mid*(1±slippage). Our cap was 0.02 (2%). On a thin book the full size can't fill inside 2% → the IOC TRUNCATES (partial fill) and discards the rest; the SDK does not retry. Result: short/"piece" orders and sub-$10 dust.
- User decision (ask_human): all-or-nothing (don't leave pieces/dust); base's 4 DCA orders Entry+C1+C2+C3 are fine (averaging by design).
- FIX (server.py `_execute_hyperliquid_real`):
  1. New `HL_SLIPPAGE = float(os.environ.get("HL_SLIPPAGE","0.05"))` (5%, the SDK-recommended default). Both BUY and SELL `market_open` calls now use it so a single IOC crosses enough book levels to fill the WHOLE order in one shot. Engine still fills at BEST available price, not the cap → realized price unchanged in normal liquidity; only truncation is prevented.
  2. Partial-fill watch: after a BUY, if filled notional < 90% of requested, log a clear WARNING (never silent).
  - Combined with the existing pre-buy balance guard (never buy unless full amount is funded) and the <$10 min-order bump, this is best-effort all-or-nothing (HL has no native FOK).
- STATUS: backend compiles + restarts clean; bot engine running. NOT live-tested against real Hyperliquid (would place real orders) — logic verified against SDK behavior. Needs prod deploy ("Save to GitHub") + live observation.


## 2026-12-09 — VERIFY + FIX: "Times to buy" multiplier (per-call buy amount)
- Rule confirmed: each call's buy amount = first_buy_amount × that call's own multiplier ("Times to buy"). first_buy $10; C1 2x=$20, C2 3x=$30, C3 4x=$40, C4 1x=$10, C5 1x=$10.
- VERIFIED actual execution (seeded first_buy $10, config 2x/3x/4x/1x/1x): real buys were Entry $10, C1 $20, C2 $30, C3 $40, C4 $10, C5 $10 — all correct (engine `_bot_tick`: amount = first_buy × rule["multiplier"]).
- FIX (`_compute_dca_ladder`, the UI ladder projection): it used an EXPONENTIAL formula `first_buy × multiplier^(i+1)` which showed wrong upcoming amounts (e.g. C2 $90, C3 $640) that did not match the engine. Changed to linear per-call `first_buy × multiplier` to match actual execution. Verified projection now returns C1 $20, C2 $30, C3 $40, C4 $10, C5 $10 (cumulative $30/$60/$100/$110/$120).

## 2026-12-09 — FEATURE: show Sponsor (upline) UID on Profile card
- Request: below "Country" on the profile card, show the upline's UID (e.g. "Sponsor: TSK100043").
- Backend (`/auth/me`): now also returns `sponsor_uid` and `sponsor_name` by looking up the user's `referred_by` → that user's `uid`/`name`. Returns null when the user has no sponsor (root/admin).
- Frontend (`Profile.jsx`): added a "Sponsor: <uid>" row directly below the Country row, shown only when `sponsor_uid` exists (data-testid `profile-sponsor-uid`).
- VERIFIED end-to-end (mlm.newbie login → /auth/me → sponsor_uid=TSK100043) and on-screen: profile card shows "Sponsor: TSK100043" under "Country: India".
- User rule: however many times a sub (e.g. C4) books profit (2x, 5x, …), it must NOT re-buy until price has fallen the FULL configured drop% BELOW the call directly above it (for C4 that is C3 × (1−drop%)). Just being "below C3" is not enough.
- GAP FOUND: the flat→re-buy recycle only required a green bounce + price < ceiling + below deepest base fill. A tiny dip just under the ceiling could recycle the sub far too high, breaking the ladder spacing.
- FIX (server.py `_bot_tick` flat branch): added `_dropped_enough` — the trough `reentry_low` must reach `ceiling × (1 − drop%)` (drop from this sub's own margin rule, `_get_margin_rule(bot, sp_call-1)`) before a re-buy can fire. Added to the re-buy condition.
- VERIFIED (seeded C4 flat with cycles=5, ceiling/C3=2.9036, drop 2% → level 2.8455): price dip ~1% below C3 (2.8746)+bounce → NO re-buy (stays flat); dip ~2.5% below C3 (2.8310)+bounce → re-buys @ 2.8423 (≤ level, below C3). Test data removed; admin wallet_usdt restored.


## 2026-12-09 — FIX: first sub-bin (C4) could buy/recycle ABOVE C3 (ceiling was base-average)
- Report (user screenshot, ETH/USDT prod): C4 Sub-Beam entry $1,472.90 was HIGHER than C3, and C4 re-bought after price rose above C3. "C4 ne C3 se mahenga buy kar liya, rate C3 se upar gaya to kyun buy kiya." (Also asked about the "2x" badge.)
- ROOT CAUSE: at new-sub creation the FIRST sub's ceiling was set to `prev_avg` = the BASE AVERAGE (Entry..C{start-1}), which sits ABOVE the deepest base fill C{start-1}. So C4's band became [C4 .. base_avg] instead of [C4 .. C3], letting C4 recycle/re-buy ABOVE C3 — breaking the strictly-decreasing ladder. (Deeper subs C5+ were already correct: ceiling = previous sub's entry.)
- FIX (server.py):
  1. First-sub ceiling now = DEEPEST base fill (C{start-1}'s entry) via `_reconstruct_initial_fills(...).min(price)`, not the base average.
  2. Recycle re-buy guard now caps on `_base_ref_deepest` (deepest base fill) instead of `_base_ref_avg` — no sub may EVER re-buy at/above C{start-1}'s entry. This also repairs LEGACY subs whose stored ceiling is the old base-average.
- "2x" badge is CORRECT: it is the configured call multiplier; verified C4 amount = $50 = first_buy $25 × 2.
- VERIFIED (seeded Entry..C4, 1%/1%/1%/2%, mult 2x): C4 ceiling = C3 entry 2.9036 (base avg was 2.9405); re-buy at 2.9221 (above C3) BLOCKED (sub retires); re-buy at 2.8295 (below C3, in band) ALLOWED; C4 amount $50. Test data removed. Backend-only; applies to existing bots on next tick once deployed.


## 2026-12-09 — FIX: base card duplicated the C4 sub-bin (Entry fill dropped by timestamp race)
- Report (user screenshot, NEAR): base card [C3] showed Order Entry $2.9230 / 8.492 NEAR and the C4 Sub-Beam card showed the SAME $2.9230 / 8.492 NEAR. User: "C4 ko C3 se 2% neeche hona chahiye, same price galat hai."
- DIAGNOSIS (reproduced in preview): the RAW trades were CORRECT and strictly decreasing (Entry 2.9782 > C1 2.9531 > C2 2.9283 > C3 2.9036 > C4 2.8501) — C4 IS 2% below C3. The bug was in `_reconstruct_initial_fills`: the `first_buy` EVENT is logged a few ms AFTER the entry BUY transaction, so the strict `created_at >= event` cutoff DROPPED the real Entry fill and slid the first-`sbm_start` window forward onto C4. Sorted DESC, C4 (2.8501) landed at base index 3 ("C3"), duplicating the C4 sub-bin card.
- Same boundary bug also affected `_true_held_from_txns`: it excluded the Entry buy, understating true_held_cost by one order (e.g. $100 instead of $125) — a real contributor to the app-vs-Binance P&L mismatch.
- FIX: added `_cycle_cutoff()` which shifts the cycle cutoff back 5s (always safely inside this cycle; cycles are minutes apart). Applied in both `_reconstruct_initial_fills` and `_true_held_from_txns`.
- VERIFIED (seeded: Entry..C4 at 1%/1%/1%/2%): base now = Entry 2.9782, C1 2.9531, C2 2.9283, C3 2.9036; C4 sub = 2.8501 → DIFFERENT. true_held_qty=42.78 (all 5 buys), true_held_cost=$125 (all 5). Test data removed. Backend-only; recomputes live from transactions so EXISTING bots are fixed on next fetch once deployed.


## 2026-12-08 — FIX (loss cause): sub-bins can no longer re-buy AT/ABOVE the base average
- Report (user video, ZEC): C4 entry $733.28 and C5 $740.99 were HIGHER than C3 ($718.69) and higher than the base average ($729.57) — sub-bins buying in INCREASING order / above the base, which the user identified as the real loss cause. Strict directive: every sub-bin (C4+) must only buy on the configured drop, entries strictly decreasing, and NEVER at/above the base average.
- ROOT CAUSE: the sub recycle re-buy (_bot_tick) only required price < ceiling (the call directly above). For a shallow sub whose band sits just under the base, the green-bounce re-buy could execute ABOVE the base average, creating a high-cost lot that then struggles / books at a loss.
- FIX: before the sub loop, compute _base_ref_avg = pure base average (Entry..C{start-1} via _reconstruct_initial_fills, fallback stored avg). Recycle re-buy now also requires price < _base_ref_avg, so a sub-bin is NEVER allowed to re-buy at or above the base average. Normal deep re-buys (price well below base) are unaffected. New sub creation already uses the decreasing DCA drop anchor.
- VERIFIED (seeded SOL: base_avg $56.75 below live $59.11, flat sub with rebound $58.67 < live): the re-buy would land ~$59 (above base avg) → GUARD BLOCKED it; sub stayed flat, no sub_position_rebuy event. A below-base re-buy is still allowed. Test data removed.


## 2026-12-08 — FINAL MODEL: Total P&L now matches Binance exactly (blended average-cost pool)
- Proof (user compared TradeSkill vs real Binance app, NEAR): TradeSkill showed +$0.86 (+2.17%); Binance showed Unrealized PnL +$0.42 (+1.02%) on 14.1394 NEAR @ ~$2.918 — app was ~DOUBLE. Root: Binance holds ONE averaged pool (no base/sub split); the app's base-only reconstruction (13.757 NEAR @ $2.8752) under-counted qty and under-stated the average, inflating profit. On a manual sell the user realised Binance's smaller number → felt cheated.
- DECISION: the ground truth is the exchange. Total Portfolio P&L and the base TP trigger now use the TRUE blended cost of the whole held pool via average-cost replay of the real ledger (_true_held_from_txns) — the exact method Binance uses. The "base average independent of subs" idea is dropped for the headline/trigger because it diverges from the real exchange pool.
- CHANGES (re-applied replay everywhere):
  - _true_held_from_txns restored to the average-cost ledger replay (sells remove coins at the running average).
  - /bots + /bots/{symbol}: true_held_qty / true_held_cost = replay.
  - Main card + SBM modal TOTAL = true_qty×live − true_cost (= Binance). BASE = TOTAL − sub-bins.
  - Sell engine base TP (_bot_tick): base_cost = replay_total_cost − sub_cost, so the auto-sell books against the same blended cost the exchange will realise.
- VERIFIED (seeded ledger BUY10@3.00, BUY10@2.80, SELL6@2.95, BUY3@2.90, SELL2@2.96, SELL1@2.97, BUY2@2.88, SELL1@2.99): manual replay → qty 15.0, cost 43.4625, avg 2.8975. /bots/{symbol} returned true_held_qty 15.0, true_held_cost 43.4625 (EXACT match). Modal TOTAL = MAIN = +$0.98 (+2.26%) at live $2.963, consistent. Test data removed.
- KNOWN SECONDARY (cosmetic): the per-call cards still show "Average (All)"/"Sells @" from the stored avg_price, which can differ from the blended replay avg. The headline Total/Main (what matches Binance) is correct; the per-card average labels are a follow-up to align to the blended avg.


## 2026-12-08 — CORRECTION: base uses PURE base-lot average (lot-based), reverted the wrong average-cost replay
- Report (user, production, NEAR/USDT): modal showed +$0.85 (+2.14%) but main card +$0.32 (+0.81%); base Entry+C1 real avg $2.8865 was already +2.14% above at live $2.948 (above the +1.25% TP, Sells@ below live) yet the bot was NOT booking profit. User restated the rule: Entry..C3 form ONE fixed average; when THAT average is +1.25% up, book the base — sub-bins are separate and must NOT change the base average.
- WHY the earlier same-day "replay" fix was WRONG: whole-position average-cost replay removes sold sub-bins at the blended average, which CONTAMINATES the remaining base average (pushes it up toward live). That made the base look like only +0.81% and suppressed the base TP trigger — the opposite of the user's lot-based rule.
- CORRECTION (reverted replay, restored lot-based reconstruction everywhere):
  - Base cost/avg = PURE current-cycle base fills (Entry..C{start-1}) via _reconstruct_initial_fills — fixed to its own orders, never touched by sub-bin sells.
  - true_held (/bots, /bots/{symbol}) = base lots + held sub-bins (each at own cost) via _held_from_detail (reconstruct + subs). Reconciles to position_qty; not double-counted (base calls 0..start-1 and subs start.. are disjoint lot sets even when prices coincide).
  - Sell engine base TP (_bot_tick): base_cost from the pure base fills (5% reconcile guard), so tp_trigger = pure_base_avg×(1+TP%).
  - _true_held_from_txns neutered (returns 0,0) — no longer used for base logic.
  - Frontend modal/main card unchanged from the true_held wiring: TOTAL = true_qty×live − true_cost, BASE = TOTAL − sub-bins.
- VERIFIED (seeded NEAR: base Entry 6.793@~2.875 + C1 6.964, stored avg contaminated to $2.9487): true_avg = $2.8752 (pure), true_held_qty 13.757 = position_qty. At live $2.933 main card = +$0.80 (+2.01%) = modal TOTAL = MAIN = Entry(+$0.29)+C1(+$0.5); old drifted-avg showed −$0.22 (false, suppressed the sell). _bot_tick → base ARMED (peak set) at live above pure trigger $2.9111; old drifted trigger $2.9856 would never arm. Screenshot confirmed modal TOTAL=MAIN=+$0.78, "Average (All) $2.8752" = pure, "Sells@ $2.9111" consistent. Test data removed.


## 2026-12-08 — FIX (root): TRUE P&L via ledger replay — kills the false-profit/double-count bug
- Report (user, production, deployed but STILL broken, ZEC): main card showed PROFIT (+$1.9) while the SBM modal / reality showed LOSS (-$1.67). Also base cards duplicated the sub-bins (Entry $807.50 = C4 $807.50, C1 $778.42 = C5 $778.42).
- ROOT CAUSE: the earlier true_held_cost used _held_from_detail(reconstruct + holding subs). When the reconstructed base fills coincide with active sub-positions (recycled bots, 38 buys/27 sells), that summation DOUBLE-COUNTS → true_held_qty ≈ 2×position_qty → the 3% reconcile guard rejected it → main card fell back to the drifted stored avg_price → false profit persisted even after deploy.
- FIX: new _true_held_from_txns(user, symbol) — replays this cycle's real BUY/SELL ledger (since the latest first_buy event) with standard average-cost accounting. Unambiguous, reconciles to position_qty, can NEVER double-count. Wired into:
  - /bots list and /bots/{symbol}: true_held_qty / true_held_cost.
  - Main card (Trades.jsx): floating = true_qty×live − true_cost when reconciled (<5%).
  - SBM modal: TOTAL = true_qty×curPx − true_cost; Sub-Bins = sum of real sub cards; BASE = TOTAL − Sub-Bins (so base/sub/total are always consistent and never double-counted).
  - Sell engine base TP (_bot_tick): base_cost = true_whole_cost − sub_cost (replay-based) instead of the reconstruct-based value, so the actual sell trigger matches the modal display.
- VERIFIED (seeded ZEC: 7-buy ledger, true_avg $778.27, stored avg drifted to $760): /bots → true_held_qty 0.446 = position_qty, true_held_cost 347.11. At live $769.76 main card = -$3.79 (TRUE loss) vs old engine-avg +$4.35 (false profit). Modal: TOTAL -$4.13 = BASE -$1.4 + SUB-BINS -$2.73 (consistent). Screenshot confirmed. Test data removed.
- KNOWN REMAINING (cosmetic): base reconstruction cards can still visually duplicate a sub-bin's price (Entry card vs C4 card), but the headline P&L numbers (total/base/subs) are now correct and reconciled because base is derived as total−subs, not summed from the duplicated cards.


## 2026-12-08 — FIX (money-critical): base TP SELL now triggers off the REAL average, not the drifted engine avg
- Report (user, production ZEC): base average had clearly crossed +1.25% (live $770 was ABOVE "Sells @ $765.29", which is real_avg×1.0125) yet the bot did NOT sell, and the main card showed only +$0.27 while the cards summed to +$0.74. User: "rule to Entry..C3 average +1.25% par sell hai — trigger aa jana chahiye, par nahi ho raha, main card kami dikha raha hai."
- ROOT CAUSE (server.py _bot_tick base TP, ~line 4096): base_cost = position_qty×avg_price − _sub_cost used the STORED avg_price. After sub-bin sells/recycles that avg drifts HIGH (e.g. $764.84 vs real $755.86), so base_avg and tp_trigger are too high (trigger $774 instead of $765) → the bot waits for a price that the real average already passed → MISSES the legitimate +TP% sell, and books/【reports less profit.
- FIX: compute base_cost from the REAL reconstructed base fills (_reconstruct_initial_fills, Entry..C{start-1}) when they reconcile with the held base qty (|Σfill_qty − base_qty|/base_qty < 3%); else fall back to the stored avg. Now tp_trigger, base_floor and the booked profit (cost_basis=base_avg) all use the TRUE average. Non-destructive: stored avg_price is NOT mutated.
- VERIFIED (seeded SOL, live $59.54): real_avg $57.75 (trigger $58.47) vs drifted avg $60.73 (trigger $61.49). One _bot_tick → peak_price set to $59.54 = base correctly ARMED (will sell on pullback). With the old drifted trigger ($61.49 > live) it would never arm. Test data removed.
- Combined with the same-day display fix, the main card, SBM modal AND the actual sell engine now all use the real per-order average. No separate data migration needed — the sell logic self-heals from the real fills each tick.


## 2026-12-08 — FIX (display): header P&L now = SUM of the per-call cards (exact per-order data, no avg drift)
- Report (user SBM modal screenshot, ZEC): top "Total Portfolio P&L" +$0.23 but the cards below summed to more — Entry +$0.22 + C1 +$0.43 = +$0.65. Also each card's "Average (All)" ($763.72) disagreed with its "Sells @" ($765.29). User: "upar kam, niche jyada — exact data kyon nahi le raha?"
- ROOT CAUSE: the header/Main P&L and the card "Average (All)" were derived from the engine's stored blended avg_price (qty×avg), which drifts after sub-bin sells/recycles. The per-call cards and "Sells @" use the REAL reconstructed executed fills (own entry × qty). Two different cost bases → header ≠ sum of cards, and avg ≠ sells.
- FIX (display only, no stored-data mutation):
  - SBM modal (Trades.jsx ~292): base cost/avg/P&L now computed from the REAL reconstructed base fills (realInitCost / realInitPnl) when they reconcile with held qty (|initQty−baseQty|/baseQty < 3%); else fall back to engine avg. So Total Portfolio P&L = Main Position P&L = exactly the sum of the cards, and "Average (All)" matches "Sells @".
  - Backend /bots list (server.py ~1934): for bots with position_qty>0 only (cheap — a couple of running bots), attaches true_held_qty / true_held_cost from _held_from_detail(_sub_position_breakdown(... real fills ...)).
  - Main trade card (Trades.jsx ~669): Total Portfolio P&L now uses true_held_qty×live − true_held_cost when available & reconciled, else qty×(live−avg). Main card and SBM modal now show the SAME exact number.
- VERIFIED (seeded SOL: real fills 0.025974@759.69 + 0.026592@752.09, engine avg drifted to 763.72): /bots → true_held_cost=39.73 (real) vs qty×avg=40.15 (drift). At live $59.41: main card & modal both = -$36.61 = Entry(-$18.19)+C1(-$18.42) exactly; old engine-avg number was -$37.02. "Average (All)" now $755.85 (real) not $763.72. Screenshot confirmed Total=Main=sum of cards. Test data removed.
- NOTE: this makes the DISPLAY exact & consistent everywhere without touching stored records. The engine's stored avg_price is still drifted and still drives actual sell triggers/Sells@ — a one-time backend recompute migration is still the full fix for live selling (offered, needs production data).


## 2026-12-08 — UX: Smart-profit-lock banner now names the EXACT call(s) about to sell
- User idea: the main trade card's "Smart profit lock active — riding the peak" banner was generic; user wanted it to say WHICH call (Base / C4 / C5 / C8…) hit its take-profit and is about to sell, so there's no confusion about which position will fire next.
- CHANGE (Trades.jsx main card banner, ~line 937): replaced the single generic banner with a per-call list. Computes armed calls from bot.peak_price (Base) + each holding sub_position whose peak>0, resequenced to display labels (C4,C5,…) exactly like the SBM modal (sort by entry desc, label = sub_position_start+idx). Heading lists the armed names ("C4 & C6 riding the peak ↑"); body shows each armed call's peak → sell-trigger (peak×(1−callback%)). Non-armed calls (peak=0) are excluded. Banner now also shows when ONLY a sub-bin is armed (previously it only rendered when the base/whole was armed).
- Also removed the confusing "(locking +0.17%)" line (that % was computed off the drifted avg and misled the user).
- BUGFIX (cosmetic): fixed pre-existing double-"$" ("$$771.62") in both the main banner and the SBM modal "Riding peak" line — fmtPrice already prepends "$", so the literal "$" prefix was removed.
- data-testid: bot-tp-trailing-{symbol} (banner), bot-armed-{symbol}-{label} (each call row).
- VERIFIED (seeded SOL bot, admin): base peak reset by live tick (far below avg) so Base excluded; subs C4(peak97.3) & C6(peak95.1) shown with sells ≈ $97.11 / $94.91; non-armed C5(peak0) excluded. Clean single-$ render confirmed via screenshot. Test bot removed after.


## 2026-12-08 — BUGFIX (money-critical): SELL accounting drift — card showed FALSE profit while really in loss
- Report (user video, ZEC live): main card / "Total Portfolio P&L" = +$0.32 (profit) but SBM breakdown Main Position -$2.48 + Sub-Bins -$3.23 = -$5.71 (loss). Header and true held-position sum disagreed; user feared base could TP-sell at a real loss.
- ROOT CAUSE (_execute_trade SELL, server.py ~3725): on a sell it kept avg_price CONSTANT and set remaining_amt = remaining_qty × blended_avg. So when a CHEAP sub-bin sold, it was removed at the blended avg (not its own low cost) → the pricey base's implied avg got understated → engine avg drifted DOWN → main card showed false profit while real held coins were in loss; base_avg (derived from drifted avg) could also TP-trigger at a real loss.
- FIX: on SELL, remove the sold lot at its OWN cost basis: remaining_amt = position_amount − qty×_cb (_cb = sub entry, or blended avg for base/whole sell); avg_price = remaining_amt/remaining_qty. Now position_amount/avg always reflect the TRUE cost of coins still held → main card Total Portfolio P&L matches the held-lots breakdown and Binance; base TP uses the true base cost.
- VERIFIED (demo): Entry 0.1@100 + sub 0.1@90 (qty0.2/amt19/avg95). Sub sells @91 → remaining qty0.1/amt$10/avg$100 (was avg stuck $95). At live $96 → Total P&L = -$0.40 (true loss); old buggy avg=95 showed +$0.10 false profit. Backend 200.
- CAVEAT: fixes go-forward accounting. EXISTING production bots already have drifted stored avg/position_amount from past sub sells — they will NOT self-correct instantly; a one-time transaction-replay recompute per bot is needed to fix already-open positions (offered to user, needs their live data; not yet built).


- Follow-up to the sub-bin scalp fix. User suspected recycled sub-bins cut in loss / TP shrinking. Deep audit of EVERY sell path:
  - CONFIRMED: recycle (rebuy, server.py ~4017) does NOT modify tp_pct — TP stays 1.25% every cycle; sp_tp recomputed from the new (lower) entry. TP never shrinks.
  - FIX 2 — sub CEILING-CROSS (~line 3920): previously closed a holding sub at market whenever price>=ceiling with NO profit check. If the sub was rebought very close to its ceiling, the ceiling-close booked a near-breakeven LOSS after fees. Added fee floor: only close a HOLDING sub at ceiling if price >= entry×1.003 (covers ~0.2% fee); else keep holding until it clears the floor. Flat subs still retire at ceiling.
  - FIX 3 — BASE/whole TP (~line 4080): had the same fast gap-down bug as the scalp — `price > base_avg` let it sell the base at near-breakeven if price gapped past the pullback trigger. Added base profit floor = base_avg×(1+(tp%−callback%)); below floor → hold & wait.
- VERIFIED (demo engine): T1 recycle sell +1.3%, tp% still 1.25; T2 ceiling rebought-close (entry 101.9/ceiling 102) → HOLD at 102.0 (loss avoided), CLOSE at 102.3 +0.39%; T3 base gap-down 100.30 → HOLD, recovery 101.10 → base SELL +1.1%. Backend 200. Harness removed.
- Net: NO sell path (sub scalp, sub ceiling-cross, or base TP) can book a loss now. Deploy required for live.


- Report (user, live): despite 1.25% TP + 0.25% callback, some sub-bin SELLs booked a LOSS (ZEC -$0.05/-0.11%, ETH -$0.11/-0.21%), especially after a sub recycled 1-2-3 times.
- ROOT CAUSE (server.py sub-bin trailing scalp, ~line 3952): sell condition was `price <= pull and price > sp_entry`. After arming at entry×(1+tp%), if price GAPPED DOWN fast in one ~10s tick (more than the callback, down to just above entry), `price <= pull` stayed true and it SOLD at the current gapped price (e.g. +0.3%) → after ~0.2% exchange fee = net LOSS. The 0.25% callback is measured from peak, but execution used the current (crashed) price with no profit floor.
- FIX: added PROFIT FLOOR = sp_entry × (1 + max(tp% − callback%, 0)/100) (e.g. 1.25−0.25 = +1.0% min). `want_sell = price <= pull AND price >= profit_floor`. If price gaps below the floor, the sub does NOT sell — it HOLDS (peak retained) and waits for price to climb back into the profit zone. Guarantees every scalp books ≥ (tp−callback)% gross, comfortably above fees → a sub-bin is never cut in loss. Ceiling-cross path unchanged (ceiling > entry ⇒ always profitable).
- VERIFIED (demo engine _bot_tick, controlled ticks): BUG scenario entry=100/arm=101.25/floor=101.0 — gap-down to 100.30 then 100.10 → HOLD (no sell); recovery to 101.02 → SELL +1.02%. NORMAL: peak 101.60, pullback 101.30 → SELL +1.3%. Backend healthy (200). Harness removed.
- DEPLOY required for user's live server.


- Request (mockup): expanded tx details — har detail apni line par icon + label (left) : value, neeche 1px #E5E7EB divider, equal spacing, Profit green, white bg + blue theme. Collapsed card & logic unchanged.
- FIX (Transactions.jsx): KV component redesigned — accepts icon (lucide) + boldLabel; row = icon(primary/blue) + label(44% w) + ":" + value(flex-1, mono semibold), py-2.5, border-b #E5E7EB with last:border-b-0. Detail container bg → white. Icons: Date=CalendarDays, Order=FileText(+Copy/Check), Filled=Coins, Deal=Layers, AvgBuy=BarChart3(green), Profit=TrendingUp(green/red), Mode=Settings(bold label), Source=Bot(bold label).
- VERIFIED (preview screenshot, SELL expanded): all 8 rows line-by-line with icons + grey dividers, green Avg Buy & Profit, bold Mode/Source, copy on Order Number. Compiled clean. Collapsed card/border/logic untouched.


- Request (screenshot, live): history cards par border lagao.
- FIX (Transactions.jsx): each tx card inline style — 1.5px faint full border + 4px solid left-accent, colored by side (BUY #10B981 green, SELL #F87171 red). Buy/sell instantly distinguishable. Open-state primary highlight preserved.
- VERIFIED (preview screenshot): green borders on BUY, red on SELL. Compiled clean.


- Request: Trade History (/transactions) ka time UTC ki jagah IST dikhe.
- FIX (Transactions.jsx): fmtDateUTC/fmtTimeUTC/fmtFullUTC → fmtDateIST/fmtTimeIST/fmtFullIST using timeZone "Asia/Kolkata"; labels "UTC" → "IST". Row + expanded Date + date-filter label all IST.
- VERIFIED (preview): 14:25 UTC → 19:55 IST; page shows IST only (0 UTC). Compiled clean.


- Request: Asset (Wallet) page ke Deposit/Send/P2P/Swap row me Swap "Coming Soon" card hatao; uski jagah "Trade" card jo poori Binance-synced order history dikhaye (order number, qty, deal amount, time).
- FIX (frontend only, Wallet.jsx): swap card → trade card (CandlestickChart icon, label "Trade", testid wallet-trade); onClick ab navigate("/transactions"). Removed unused toast + Repeat imports.
- NOTE: /transactions (Transactions.jsx) "Trade History" page PEHLE SE bana tha — har Buy/Sell row, expand par Order Number (binance_order_id), Filled Quantity, Deal Amount (USDT), Avg Buy Price, Profit, Mode, Source, exchange badge. Real stored exchange fills se (= jo bot ne Binance par actually execute kiya). SELL profit ab NET (0.2% fee minus) dikhata hai.
- VERIFIED (preview screenshots): Asset row = Deposit/Send/P2P/Trade; Trade click → Trade History opens with ZEC rows, SELL net profit +$0.08/+$1.21. Compiled clean.
- CAVEAT: data = bot ke execute kiye orders (stored at execution, real trades me actual Binance order id). Binance par alag se (bot ke bahar) kiye manual trades isme nahi aate — ye live /myTrades re-fetch nahi hai.


- Request: Revenue cards & Trade History ka profit se Binance ki ~0.2% trading fee (0.1% buy + 0.1% sell) automatically minus karke NET realized profit dikhana; deduction poore trade volume (sell proceeds) par, sirf profit par nahi; koi alag fee line nahi (data clean).
- WHY: abhi gross profit dikhta tha → user ko lagta tha TradeSkill pe zyada profit, par Binance balance se mismatch.
- FIX (backend, server.py): added BINANCE_FEE_RATE=0.002 + helper _net_profit(gross, volume)=gross − 0.002×|volume|. Applied (read-time, non-destructive — stored raw profit untouched) in all user-facing SELL-profit surfaces:
  (1) GET /transactions — each SELL row profit → net; (2) _income_summary aggregation — $sum uses $subtract(profit, 0.002×amount); (3) _income_history_page — trading_profit row amount → net; (4) /revenue/summary — total/today/daily/by_date/by_symbol all net; (5) /revenue/pair/{symbol} — cumulative/today net. MLM commission income kinds NOT touched (no Binance fee on those).
- VERIFIED (curl, seeded FEETEST: SELL vol$100/gross$1.00 & vol$50/gross$0.50): transactions→0.80 & 0.40; revenue/pair cumulative=1.2 (gross1.5−0.3fee); revenue/summary by_symbol=1.2; revenue/income trading_profit=0.8 & 0.4. BUY rows unchanged. Test data cleaned.
- CAVEAT (told user): display-layer flat 0.2%. If a user pays Binance fees in USDT, _execute_trade's _parse_fill may already net the sell-side quote commission → slight over-deduction (double). Most users pay in BNB (fee in base/BNB, not netted) so stored profit is gross → this is the correct single fee deduction. Needs deploy to live.


- Request: main Trade card ne pehle "Floating P&L" as base-only dikhaya; user ko poori position (base + sub-bins) ka combined result chahiye.
- FIX (frontend only, Trades.jsx BotRow): removed base-only strip (_mSubs/baseQtyM/baseCostM/baseAvgM). floating/floatPct now = engine's full blended position = qty×(live−avg) and (live−avg)/avg×100 — which EQUALS basePortion + sum(each sub's own P&L). Label "Floating P&L" → "Total Portfolio P&L". testid bot-total-pnl-{symbol}. SBM modal still shows the base vs sub-bins split separately.
- VERIFIED (preview, seeded SOLUSDT base+3 subs, live $61.07, avg 94.0436, qty 0.74434): main card = -$24.54 (-35.06%) == 0.74434×(61.07−94.0436). Compiled clean; seed removed.
- NOTE: display-only, no execution change. Deploy = frontend rebuild + nginx reload.


- Request: show base calls P&L + sub-bins P&L COMBINED so the user sees the whole position's profit/loss at a glance (not only the separated Main vs Sub-Bins numbers).
- FIX (frontend only, Trades.jsx SBMModal): added a headline "Total Portfolio P&L" row ABOVE the Main Position / Sub-Bins breakdown. Value = basePortion (base floating P&L) + subPnlTotal (sum of each sub-bin's own-entry floating P&L); % = total/totalCost. Added vars subPnlTotal, totalPortfolioPnl, totalPortfolioCost, totalPortfolioPct. Sub-Bins row now reuses subPnlTotal (removed duplicate inline IIFE calc). data-testid: sbm-total-portfolio-row, sbm-total-portfolio-pnl.
- VERIFIED (preview, admin, seeded SOLUSDT base+3 subs): Total -$23.52 (-33.61%) == Main -$14.25 + Sub-Bins -$9.27 (exact sum). Frontend compiled clean; seed bot + seed script removed.
- CLEANUP: removed dead `const SBM_START = 5;` (unused; real logic uses data.sub_position_start=4).
- NOTE: display-layer only, no execution/accounting change. Deploy = frontend rebuild + nginx reload.
- QA (this session, demo engine _bot_tick, controlled ticks — all PASS): (A) SBM C4 TP+0.25% callback sell independent, base untouched; (B) ceiling-cross retire + rebuy-guard (no rebuy at/above ceiling, rebuy only below on green bounce); (C) partial recovery deepest-first (C6→C5→C4) then base LAST at its own TP. Guards confirmed: base never sells below base_avg (server.py:4072); no sub sells below its own entry (server.py:3952). Average is dollar-weighted (server.py:3597-3600 / demo 3683-3685).


## 2026-12-01 — FEATURE: Revenue history — calendar date picker (full history, all tabs)
- Report: Revenue page history showed only TODAY (e.g. "01 Dec · 28 trades") even though user traded many days. Cause: /revenue/income capped history[:400]; a big-team user's daily commission/royalty records fill the 400 window, starving older trading_profit days.
- FIX backend (/revenue/income): added optional ?date=YYYY-MM-DD. When given, queries bot_transactions + transactions filtered to that IST day (UTC range on created_at), returns the FULL day's history (no 400 cap), plus "date" in response. Bad date → safe fallback (no crash). Default (no date) unchanged.
- FIX frontend (Revenue.jsx): top-right calendar icon is now a native date picker (mobile-friendly, max=today). Picking a date fetches /revenue/income?date=X and the history list (any tab: Trading Profit, Commission, Global Vn, etc.) shows that day's records; a chip shows the selected date with an X to clear. Summary cards stay global. rows base uses dayHistory when a date is active.
- VERIFIED (preview, admin): no-date → 300 records; date=2026-11-30 → that day's records only; bad date → 200 safe. Backend syntax OK, frontend compiled clean.
- NOTE: default list still shows recent (grown list, grouped by day for trading_profit); the calendar is the way to open ANY past day fully. "last 10 days + next" pagination not added — calendar covers it.


## 2026-11-29 — FIX: SBM modal count now matches badge (holding-only, no flat clutter)
- Report: SBM badge showed 8 (holding) but the modal/detail listed 12-13 because flat (sold, waiting-to-rebuy) subs were included as cards. User wants both to show the SAME active count (8); flat ones should re-activate via recycle, not pile up in the view.
- FIX (backend _sub_position_breakdown): sub-bin section now includes ONLY state=="holding" && qty>0 subs (flat excluded), still renumbered sequentially by price (C{sbm_start}…). So badge == modal count == number of cards. When a flat sub re-buys (engine recycle on green bounce), it re-appears as active (+1); a holding sub that sells drops off (-1).
- Verified (preview): synthetic bot with mixed holding+flat → breakdown returns only the 4 holding subs as C4/C5/C6/C7. Syntax OK.
- Deploy: backend restart (+ frontend rebuild for the earlier SBM-badge change if not yet deployed).
- PENDING (user-confirmed, separate): Auto-Trigger Ladder (TradingPair.jsx) live re-arm display — show sold calls as "Re-arming/Available" green + "Left" count up. Not yet implemented.


## 2026-11-29 — FIX: main-card SBM badge count = real active (holding) sub-bins
- Report: main Trade card showed "SBM 10" (from mc_count ladder: mc_count - (SBM_START-1)) while only 4 sub-positions were actually holding. User wants the badge to reflect REAL active subs and be dynamic (buy +1, target-hit sell -1).
- FIX (frontend only): main card `sbmBeamCount` now = `bot.sub_positions.filter(state==="holding" && qty>0).length` (raw sub_positions IS in the /bots list response; sub_positions_detail is NOT). Modal `beamFilled` = beamLevels.filter(sub_state==="holding").length. Badges at Trades.jsx ~L691 (pill) & ~L792 (button) both use sbmBeamCount. SBM_START const now unused (harmless).
- Verified: frontend compiled clean. User's bot (4 holding subs) → badge shows 4. Deploy = frontend rebuild + nginx reload.


## 2026-11-29 — FIX: SBM sub-bins display — clean sequential renumber (no phantom cards)
- Report (user, live Binance bot): stored subs were C4, C11, C12, C13 (gaps) with C5–C10 missing; trade screen showed PHANTOM "profit" cards (C8/C9/C10 reconstructed from the geometric ladder) that could never sell because no real position existed. User wanted each sub-bin persistent & shown as a clean gap-free ladder; a sub that books should re-buy the SAME number, a new number only on a deeper drop.
- Diagnosis (prod DB, user-run scripts): bot mc_count=13, avg 739.09, position_qty healthy (heal working), block=None everywhere. Only 4 real holding subs (C4/C11/C12/C13, entries 739.71/736.75/732.19/723.17), all underwater vs ~720 live → correctly holding. Historical sub_position_tp events (C5/C6/C7 @ 705–758) prove the trailing rule works. The "C8/C9/C10 profit that never sold" was purely the reconstructed/phantom display.
- FIX (display-only, SAFE — no DB migration, no engine/money change): _sub_position_breakdown now emits the sub-bin section from REAL stored sub_positions ONLY (state holding/flat or qty>0), sorted by entry price descending, RENUMBERED sequentially from sub_position_start (C4, C5, C6…). Carries real_call for action mapping. Initial orders (<sbm_start) still reconstructed & blended. No phantom cards. Fixes the existing bot instantly (computed live).
- Frontend (Trades.jsx): beamFilled = real sub count; flat subs show "WAITING RE-BUY". SBM card SELL NOW is no-op (display) so renumber is risk-free.
- VERIFIED (preview): synthetic bot gapped subs C4/C11/C12/C13 → display C4/C5/C6/C7 (gap-free, descending), real_call preserved. Syntax OK, frontend compiled clean.
- NOTE: engine "never wipe sub-bins on whole-position TP" NOT changed (optional future); user said future behaviour is fine, only wanted existing display cleaned.



## 2026-06 — Perceived speed / instant navigation
- Added `src/lib/useCachedState.js`: drop-in useState replacement that persists to localStorage (stale-while-revalidate). Pages now paint last-known data instantly on tap, fresh data loads in background.
- Wired into: Dashboard (pairs/wallet/rank), Market (movers; coins already cached), Rank (ranks/me), Rewards (pool), Referral (data). Wallet & Revenue already had their own caches.
- Removed now-unused imports (Search/Bitcoin/LineChart in Dashboard; useState in Rewards/Referral).
- Verified: login + navigation across /rank /rewards /referral /market /revenue, no crashes.

## 2026-06 — Cycle / One-Shot sync fix (trade_method <-> trade_mode)
- BUG: Trade Settings saved `trade_method` ("Cycle"/"One-Shot") while Trade screen read/wrote `trade_mode` ("cycle"/"oneshot"). Two disconnected fields -> setting One-Shot in Settings still showed Cycle in Trade section; user had to re-toggle manually.
- FIX (backend/server.py): treat One-Shot as a single concept kept in lockstep.
  - Added `_is_oneshot(bot)` and `_normalize_trade_fields(doc)` helpers.
  - Settings save (POST /bots/{sym}) now also writes trade_mode synced from trade_method.
  - Mode toggle (POST /bots/{sym}/mode) now also writes trade_method synced from trade_mode.
  - Bot start preserves the chosen one-shot state (no longer force-resets to cycle).
  - sell-now + take-profit one-shot completion reset BOTH fields together.
  - GET /bots and GET /bots/{sym} normalize both fields (fixes legacy/out-of-sync docs for display).
  - DEFAULT_BOT_CFG includes trade_mode.
- Verified via API: Settings One-Shot -> both GET endpoints show method=One-Shot/mode=oneshot; toggle cycle -> both Cycle; reverse toggle oneshot -> Settings shows One-Shot.
- 'Open position double' amount logic left unchanged per user ("ise rahne do").

## 2026-06 — Referral: Direct / Team tabs + Team-by-Rank drilldown
- Added Direct + Team same-size tab cards above the referral list (Direct selected by default).
- Backend: new GET /referral/team-by-rank — BFS whole downline, groups all members by rank V1..V10, returns per-rank counts + members (name, activated, rank, created_at, own team_size).
- Frontend (Referral.jsx): Team tab -> V1..V10 rank list (with counts) -> tap a rank -> members shown in the SAME card format as Direct Referrals (name, Active/Inactive, ★rank, Joined date, Total Team). Extracted shared MemberRow component. Back button returns to rank list.
- Verified in preview: Direct list, Team rank list (18 @ V1 for demo.team1), V1 members drilldown all render correctly.

## 2026-06 — Team-by-Rank: perf fix + 20/page pagination
- ROOT CAUSE of "Team" tab long loading: no index on users.referred_by -> every BFS level did a full collection scan (very slow on large production teams). Added db.users.create_index("referred_by") at startup + created it on live DB. Rank list now loads ~0.2s.
- Added 20-per-page pagination in the rank member drilldown (Referral.jsx): "Showing X–Y of Z", Prev/Next buttons (first page auto). Client-side slicing of the fetched rank list.
- Verified in preview with 26 V1 members: page1 1–20, Next -> 21–26, Prev/Next enable/disable correctly.

## 2026-06 — Team member cards: genealogy depth "Level X" label
- team-by-rank now computes each member's depth below the logged-in user during BFS (direct = Level 1, their referrals = Level 2, ...). Added `depth` to each member payload.
- Referral MemberRow shows a thin "Level {depth}" label under the email (only when depth present). Verified: directs show Level 1, sub-members Level 2.

## 2026-06 — OTP delivery fix (signup / forgot / withdrawal)
- ROOT CAUSE: RESEND_API_KEY was invalid (401 "API key is invalid") -> every _send_otp_email raised -> "Could not send OTP email" on signup, forgot-password and withdrawal.
- FIX: switched _send_otp_email to Emergent managed email proxy (https://integrations.emergentagent.com/api/v1/email/send, X-Email-Key). No Resend account/key or domain verification needed; platform-verified domain delivers to any recipient. Added _assert_safe_email guardrail gate (no forms/credential-asks/unsafe links). Existing OTP HTML template reused.
- backend/.env (PREVIEW) added: EMERGENT_EMAIL_KEY, EMAIL_FROM_NAME="Trade Skill". RESEND_API_KEY no longer read (left in place, harmless).
- Verified: send to delivered@resend.dev -> HTTP 200 ok:true. (demo.team1@tgxbot.com -> 422 undeliverable because tgxbot.com is a fake domain; real emails deliver.)
- PRODUCTION TODO (VPS): add EMERGENT_EMAIL_KEY=ek_0a1558a448e6abbe7684590104fe54e0 and EMAIL_FROM_NAME="Trade Skill" to /opt/tradeskill backend .env, then redeploy + restart backend. Sends draw from the Emergent account credits/Universal Key.

## 2026-06 — Admin panel: names in Deposits/Withdrawals + reliable "Login as user"
- /admin/deposits now enriches each row with `name` (fallback: email prefix). AdminPanel deposit row shows Name (bold) + email below.
- /admin/withdrawals now enriches each row with `name`. AdminWithdrawals row shows Name + email.
- "Login as this User" (impersonate): removed window.confirm() which silently fails on some mobile webviews (user reported tap did nothing). Now taps directly -> toast -> mints user token -> opens user account; ImpersonationBanner (AppShell) lets admin return. Backend endpoint + Bearer-over-cookie priority verified correct.
- Verified via minted admin JWT: deposits (30) and withdrawals (15) both return name+email.

## 2026-06 — MLM payout rule: inactive uplines (confirmed by user)
RULE: Direct referral, trading commission & support income only to ACTIVE uplines. Inactive DIRECT sponsor's own share -> company reserve. Rank-based differential keeps flowing to qualified ACTIVE uplines.
- _distribute_trading_deduction (profit 25% fuel): inactive upline is now TRANSPARENT — it neither earns nor blocks; the rank differential flows up to the next ACTIVE qualified upline. Only truly unclaimed budget (12% - highest active) -> company_reserve. (Previously inactive upline's differential went to company AND blocked higher uplines.) Tested: inactive L10 skipped -> active L8 earned $9.50, reserve $2.50, total $25.
- bot_wallet_activate distribution: BASE (direct) income slot now belongs to the DIRECT sponsor. If direct sponsor INACTIVE -> base direct income -> company_reserve (not absorbed by a higher upline). Rank difference + support still cascade to ACTIVE uplines above. Active-sponsor case unchanged (no regression). Tested both cases, each balances to $50.
- Both changes backend-only (server.py). Needs deploy.

## 2026-06 — Margin-call drop based on LAST BUY PRICE (dev instruction)
- Verified the live/demo engine ALREADY triggers each DCA from the last FILL price: every _execute_trade BUY path (KuCoin/LBank/Binance/demo) stores last_buy_price = this order's fill and next_buy_price = fill × (1 - drop%); monitor loop uses the stored next_buy_price. So triggers compound from the previous buy, not the initial entry.
- Fixed _compute_dca_ladder preview anchor: now chains from last_buy_price (was avg_price for open positions) so the Settings preview matches the engine. Numeric check: $100,10% → 90, 81, 72.9, 65.61.
- Backend-only; needs deploy.

## 2026-11-26 — SBM modal cards sized/laid out like the main Trade card (frontend)
- Widened SBM (Sub-Beam Mode) modal: max-w-sm→max-w-md, outer px-5→px-3, inner p-5→px-4 pt-5 pb-4 so cards get the same width as the main Trade bot cards.
- LevelCard (used by BOTH Initial Safety Orders and Sub-Position sections) now matches the main BotRow card: CoinIcon 32→34, title 13.5→14px, all stat values 14→15px; card gaps space-y-1.5→space-y-2.
- Header locked to a single line (title truncate + SUB-BEAM badge shrink-0/whitespace-nowrap) so Safety Order and Sub-Position cards always have identical height.
- Frontend-only; compiled clean (pre-existing html5-qrcode warnings only); needs deploy (git pull + yarn build + reload nginx).

## 2026-11-26 — Sub-Position cycle-count badge (SBM)
- Backend _sub_position_breakdown now returns `cycles` and `sub_state` per level (read from bot.sub_positions records).
- Frontend: each Sub-Position card header shows a small violet "⟳ Nx" badge when cycles>0 (data-testid sbm-cycles-<level>). Safety-order cards unaffected.
- Verified via isolated call: C5 cycles=3, C6 cycles=1. Frontend+backend compile clean. Needs deploy.

## 2026-11-26 — TP trailing (profit-lock) strip on bot card
- BotRow: when position open AND TP armed (effPeak>0), shows a green "Smart profit lock active — riding the peak ↑" strip (data-testid bot-tp-trailing-<symbol>).
- Strip shows live peak, the climbing sell trigger = peak×(1-tp_callback%), and the locked profit %. Makes trailing/smart-hold visible (sell only on red pullback). Uses existing peak_price from /bots list + live stream; no backend change needed.
- Frontend-only, compiled clean; needs deploy.

## 2026-11-26 — SBM Sub-Position trailing sell indicator
- Backend _sub_position_breakdown now returns per sub: `peak`, `trailing` (state==holding & peak>0), `trail_sell_price` = peak×(1−whole_take_profit_callback%).
- Frontend LevelCard: when a Sub-Position is riding a peak, shows a green strip "Riding peak $X ↑ — sells on a C% dip, ≈ $Y" (data-testid sbm-trailing-<level>).
- Verified: C5 holding peak 760 → trail_sell 758.1; C6 flat → no strip. Compile clean. Needs deploy (backend + frontend).

## 2026-11-27 — FIX: SBM sub-position sells recorded wrong (near-zero/negative) profit
- Root cause: _execute_trade SELL computed profit = proceeds − qty×bot.avg_price (MAIN blended average) for ALL sells. SBM sub-positions buy at a dip (lower than blended avg), so their TP scalp sells were booked against the higher main avg → profit came out ~0/negative, so Revenue showed no Trading Profit even though Binance booked a real gain.
- Fix: added optional cost_basis param to _execute_trade + all 3 real-engine helpers (binance/kucoin/lbank/hyperliquid) and the demo path. Sub sells (ceiling close + trailing scalp) now pass cost_basis=sp_entry so profit = proceeds − qty×sub_entry (matches exchange realized PnL). Main-position sells pass nothing → unchanged (use avg_price).
- Backend-only; syntax OK, backend healthy. Needs deploy + backend restart. NOTE: already-recorded (pre-fix) sub-sell transactions keep their wrong profit; only new sells are correct. A fresh cycle will show correct Trading Profit.

## 2026-11-27 — SBM cards now mirror the main Trade card (CYCLE/ONE SHOT/SELL NOW)
- Each SBM sub/safety card got the same 3-button row as the main bot card (same size/style), so SBM cards match the main card look.
- CYCLE/ONE SHOT switch the parent bot's mode (reuses /bots/{symbol}/mode); SELL NOW sells that specific sub-position via NEW endpoint POST /bots/{symbol}/sub/{call}/sell-now (uses cost_basis=sub_entry for correct profit, then removes the sub). SELL NOW enabled only for filled+holding beam subs.
- Verified e2e: sold Sub-Position 7 → correct profit vs sub entry, sub removed. Frontend+backend compile clean. Needs deploy.

## 2026-11-27 — SBM cards full parity: added AVERAGE/SBM/TP bottom row
- Each SBM card now has BOTH button rows exactly like the main Trade card: (top) CYCLE/ONE SHOT/SELL NOW and (bottom) AVERAGE/SBM/TP +X%. Bottom row is display-styled (AVERAGE dim when not filled, SBM gradient-active for beam, TP green with sub tp_pct).
- Verified visually in preview (admin ZEC demo). Frontend compile clean. Needs deploy.

## 2026-11-27 — SBM cards show Live/Pending label
- SBM card header now shows "Live" (filled/active) or "Pending" (unfilled) text like the main Trade card (data-testid sbm-live-<level>). Verified in preview. Frontend-only; needs deploy.

## 2026-11-27 — SBM card header matches main card format
- SBM card title now "SYM/USDT [ C<n> ]" and subtitle "CYCLE · RUNNING" (filled) / "CYCLE · PENDING" (unfilled), mirroring the main Trade card. SUB-BEAM + cycle badges retained. Verified in preview; needs deploy.

## 2026-11-27 — SBM "Live" indicator now green on all cards
- Live text + dot + check icon are green for all filled cards (previously violet on sub-beam). Pending stays grey. Verified in preview; needs deploy.

## 2026-11-27 — SBM card [ Cn ] call label now green
- The [ Cn ] call-number part of the SBM card title is now green (matches the green Live indicator); "SYM/USDT" stays in ink. Verified in preview; needs deploy.

## 2026-11-27 — Removed SUB-BEAM title badge (redundant)
- Removed the violet SUB-BEAM badge from the SBM card title (the bottom-row SBM button already indicates it). Cycle (⟳ Nx) badge kept. Verified in preview; needs deploy.

## 2026-11-27 — Sub-beam cards: top 3 buttons made non-interactive
- On SUB-BEAM cards only, CYCLE/ONE SHOT/SELL NOW now do nothing on tap (onClick guarded by !beam). Look unchanged. Safety-order (C1-C4) cards keep CYCLE/ONE SHOT working. Needs deploy.

## 2026-11-27 — FIX: TP update now reflects in SBM cards
- Bug: changing TP in Trade Settings updated the main card (+5%) but SBM sub cards still showed old TP (+1.25%), because per-sub TPs and stored sub_positions[].tp_pct were not updated.
- Frontend (TradeSettings): changing the main "Whole take profit ratio" now sets all sub_position_tps to the same value.
- Backend (upsert_bot): on editing an existing bot, each existing sub_positions record's tp_pct + tp_price is re-synced to the new per-sub TP. So SBM cards AND the engine use the new TP immediately.
- Verified e2e: TP 5% update -> all sub records tp_pct 1.25->5.0, breakdown shows 5% for all filled subs. Needs deploy (backend + frontend).

## 2026-11-27 — All SBM modal cards: CYCLE/ONE SHOT/SELL NOW non-interactive
- Made the top 3 buttons no-op on ALL SBM modal cards (Initial Safety Orders C1-C4 AND Sub-Beam C5+). Buttons kept for look/size parity but do nothing on tap. Frontend-only; needs deploy.

## 2026-11-27 — PERF: Rank page opens instantly from cache
- Bug: Rank.jsx viewLevel started null and was only set after /ranks/me resolved, so the page showed "Loading…" even when ranks/me were cached.
- Fix: initialize viewLevel from cached me.current_level → instant render on repeat visits; API still refreshes in background. Backend endpoints already fast (~0.13-0.18s). Frontend-only; needs deploy.

## 2026-11-27 — PERF: Referral team opens instantly (prefetch)
- Bug: team-by-rank was only fetched on Team-tab tap, so the team list appeared after a round-trip wait.
- Fix: prefetch /referral/team-by-rank on page mount (parallel with /referral) so the Team tab shows instantly; useCachedState keeps it instant on repeat visits. Backend endpoints already fast (~0.12-0.15s). Frontend-only; needs deploy.

## 2026-11-27 — Pool (Rewards) page colors reverted to neutral + instant
- Reverted the blue/green gradient headers (BLUE_HEADER/GREEN_BADGE/LEVEL_HEADER) to the earlier neutral theme: plain white cards, var(--border), gold icon, green Total text, neutral V-level headers. USDT logo kept on every amount.
- Page already uses useCachedState with no blocking loader → opens instantly from cache. Frontend-only; needs deploy.

## 2026-11-26 — Configurable SBM start (C4/C5)
- Trade Settings me naya "Sub-position mode start" option (segmented C4/C5 toggle, Trade method jaisa).
- Backend: `sub_position_start` ab per-bot config (default 5, clamp 2..limit). `_sub_position_breakdown.is_subbeam`, `_bot_tick` sub-creation, aur `/bots/{symbol}` detail sab per-bot value use karte hain.
- Distribution view ka text aur TP-input filter dynamic (start value ke hisaab se).
- Verified via curl (C4/C5 persist, is_subbeam shifts) + screenshot. Default restored to C5.

## 2026-11-27 — SBM modal: Initial Safety Orders combined view
- Initial Safety Orders cards (non-SBM) par per-card scary minus "Live P&L" hata diya.
- Ab in cards par: "Order Entry" (individual) + "Average (All)" (sab initial orders ka qty-weighted blended avg, har card same) + "Sells @" (= initAvg × (1+whole_tp%), jahan averaged block bikega).
- Sub-Beam (SBM) cards unchanged: individual Live P&L + TP Target (sell price) banaa rahe.
- Frontend only (Trades.jsx SBMModal/LevelCard). Verified via demo ZEC bot screenshot: Avg $917.90, Sells @ $927.08 (+1%).

## 2026-11-27 — SBM: base/first entry added to Initial Safety Orders
- `_sub_position_breakdown` ab level 0 "base entry" (pehla buy, jo margin_call_count increment nahi karta) emit karta hai — is_subbeam=False, header "[ Entry ]".
- Initial Safety Orders me ab Entry + C1 + C2 + C3 (4 orders); "Average (All)" aur count dono me first buy shaamil.
- Verified demo ZEC: Entry $962.55, Average(All) $924.02, "4 orders", Sells @ $933.26.

## 2026-11-27 — SBM modal: live price in header card
- Sub-Beam Mode ke top card (Active Sub-Positions / Status) me center me "Live Price" add kiya (us coin ka curPx, live-updating). testid sbm-live-price.

## 2026-11-27 — SBM modal instant open
- Backend get_bot ab fetch_price_cached (10s TTL) use karta hai (blocking 8s fetch_price hataya) — detail response fast.
- Frontend SBMModal: module-level sbmCache + background refresh; BotRow mount par prefetch (hasPos bots). Modal cache se instant khulta hai.
- Note: Entry(level-0) card + ye changes production par tabhi dikhenge jab backend restart ho (systemctl restart tradeskill-backend). Preview timing: 1st 0.8s, cached 0.19s.

## 2026-11-27 — App-wide performance pass
- Diagnosed: preview backend endpoints fast (0.1-0.2s); login 0.3s (20s spike was a transient cold-start/event-loop stall, not persistent). Major pages (Wallet, Trades, Dashboard, Market, Rank, Referral, Rewards, Revenue) already do stale-while-revalidate localStorage caching.
- Added caching to remaining pages: Transactions (tgx_txns_cache, unfiltered) + BotHub status (tgx_botwallet_status) → instant open.
- Backend: bot_engine_loop ab _TICK_SEM semaphore (env BOT_TICK_CONCURRENCY, default 20) se concurrency cap karta hai — bade bot fleet par thread-pool/event-loop saturation se API stall nahi hoga (login/pages responsive).
- Verified: PY OK, login x3 ~0.3s, frontend compiled (24 pre-existing warnings), app renders.

## 2026-11-27 — Trade Settings instant open
- TradeSettings.jsx: bot config + connected-exchange flag ab localStorage cache (tgx_botcfg_<sym>, tgx_connected) se seed hote hain → page turant paint hota hai (pehle `if(!bot) return blank` tak blank rehta tha). Background refresh fresh data laata hai; symbol-change par us symbol ka cache instantly seed hota hai.
- Pattern Wallet/Trades jaisa (proven). Clean compile; direct screenshot post-login rank-celebration redirect (automation) ki wajah se nahi liya.

## 2026-11-27 — Full-app perf pass (price warmer)
- Audit: only 2 slow endpoints found — wallet/summary (1.0s) & market/pairs (1.27s), both ONLY on cold cache-miss (~once/min). All other endpoints 0.1-0.2s.
- Added price_warmer_loop (background, every 25s) that force-refreshes the shared Binance all-tickers cache; started in startup alongside bot engine.
- fetch_price_cached now reads from that warm all-tickers map (TTL 30s) instead of a per-symbol Binance round-trip → wallet/summary, get_bot, etc. never pay cold-fetch cost.
- Result: wallet/summary 1.0s→0.18s, market/pairs 1.27s→0.13s, bots/{sym} 0.11s — stable even after TTL cycles. No more 1s stalls anywhere.
- Other minor pages (Profile, TradingPair, News, etc.) already fast (<0.35s); left as-is.

## 2026-11-27 — Referral page speed (server-side team cache)
- /referral and /referral/team-by-rank both run a whole-downline BFS; the Referral page calls BOTH on load + bg refresh, and the referral link was gated behind the BFS.
- Added per-user server-side cache _TEAM_CACHE (60s TTL, opportunistic cleanup >500 entries) for both endpoints → repeat/background calls instant; heavy BFS runs at most once/min even on large production teams. Referral code returns fast.
- Frontend already caches (useCachedState) + prefetches team-by-rank. Verified preview: referral 0.14-0.2s, team-by-rank 0.12-0.17s, code+team intact.

## 2026-11-27 — Referral/team SCALE to lakhs (materialized upline path)
- Problem: /referral & /referral/team-by-rank did full-downline BFS, loading EVERY member into app memory + returning huge JSON — breaks at 50k, impossible at 5 lakh.
- Added `upline` (ancestor id array, cap 300) on each user: set at registration ([referred_by]+ref.upline); idempotent startup backfill migration (upline_v1) for existing users; indexes: users.upline and (upline, created_at).
- /referral: team_total/activated via indexed count_documents({upline:uid}); per-direct subtree via gathered counts. No BFS.
- /referral/team-by-rank: rank COUNTS via aggregation group over {upline:uid} (server-side). members_by_level returned empty.
- NEW /referral/team-members?level&skip&limit: paginated member list per rank (20/page) + per-member team_size.
- Frontend Referral.jsx: rank member list now server-paginated (fetch on rank tap / page change) instead of client-side slicing of full list.
- Verified preview (217 users backfilled): counts match old BFS exactly (team_total 30, ranks 29+1); all endpoints 0.12-0.18s.

## 2026-11-27 — Fix: sell dust blocked re-entry (ZEC/Hyperliquid)
- Bug: market sells round size DOWN to the lot step (szd), leaving a sub-lot remainder. The `remaining_qty < 1e-9` check missed it, so the bot kept the dust as an open position (showed % on it) and never re-entered a fresh first_buy_amount. User saw this on ZEC/Hyperliquid after the first TP.
- Fix: treat remainder worth < ~$1 (unsellable, below exchange min) as fully closed → resets cycle, arms re-entry. Applied to all 3 real paths (KuCoin/LBank/Hyperliquid) via shared pattern.
- Note: code-correct per RCA; not runtime-tested on a live Hyperliquid fill (no real keys). User to confirm after deploy.

## 2026-11-28 — Fix: Global V{n} showed Commission Difference instead of Pool
- Bug: Revenue "Global-:V{n}" tabs (meant for Global Royalty/POOL income) also included team_commission (differential), whose level came from genealogy DEPTH (· L{n}). A high-rank (V10) user's deep-downline differential landed in the V10 bucket as "Commission Difference".
- Fix: Global V{n} tabs + backend global_{level} summary now count ONLY royalty_income (pool) for that level. Differential commissions remain under the "Trading Commission" tab.
- Files: Revenue.jsx (rows filter), server.py /revenue/income (bucket). Verified preview: global buckets now pool-only (global_2 royalty).

## 2026-11-28 — Diagnostic: SBM sub-position "profit dikhta hai par sell nahi hota" (C10)
- Report: C10 showed +6.5% → +6% → +4.9% but never sold, despite 0.1% callback. User confirmed fuel wallet = $14.9 (so `can_sell = balance>0` is TRUE — fuel gate was NOT the blocker; earlier guess wrong).
- Change (ADDITIVE): block-reason diagnostic in `_bot_tick` sub-loop + `sub_sell_blocked` bot_event + `block_reason` passthrough in `_sub_position_breakdown` + red banner on SBM card (data-testid `sbm-block-{level}`).

## 2026-11-28 — FIX (ROOT CAUSE): SBM subs never booked — tick early-returned on position_qty==0
- ROOT CAUSE FOUND & FIXED: `_bot_tick` has `if position_qty == 0: ...; return` (first-buy/re-entry branch) BEFORE the sub-position engine. On a REAL exchange, lot-size rounding on each sub sell slowly shrinks the internal `position_qty` counter; once it hit ~0, the tick treated the bot as FLAT and `return`ed — so the ENTIRE sub block (C7/C8/C9/C10 trailing sells) never ran. Display % comes from a separate path (`_sub_position_breakdown`) so cards kept showing live P&L while nothing ever sold. This is why C10 rode 6%→4.9%→3.89% and never booked.
- FIX 1 (primary, all exchanges incl. real Hyperliquid): at the top of `_bot_tick`, self-heal — `position_qty = max(position_qty, sum of HOLDING sub qtys)` and persist. Never lets the counter sit below coins we actually hold, so the early-return no longer fires when subs are holding, and the sub-sell qty cap (`min(sp_qty, position_qty)`) is correct. Only increases the counter to known-bought qty; never fabricates. Healthy bots unaffected (counter already ≥ subs).
- FIX 2 (demo path only): `_execute_trade` SELL rejected on `avg_price <= 0`. A sub-sell passes its OWN `cost_basis`, so it no longer needs the bot's blended avg. Now rejects only when there's NO cost reference at all (`_cb <= 0`). Real exchange paths (KuCoin/LBank/Hyperliquid) already used cost_basis with no avg guard — unchanged.
- VERIFIED (preview, demo synthetic): bot with position_qty=0 + 1 holding sub C10 (peak above live, entry below live, fuel present) → after `_bot_tick`: position_qty healed, C10 trailing-sell FIRED (state flat, cycles+1, `sub_position_tp` event, block_reason cleared). RESULT PASS.
- Files: server.py (`_bot_tick` heal block ~L3631, SELL guard ~L3534), plus prior diagnostic. Not yet runtime-tested on live Hyperliquid — user to deploy + confirm C10 books.

## 2026-12-02 — Revenue income: differential commission fix + scalable history (no cap, smooth)
- COMMISSION MODEL FIX (`_distribute_trading_deduction`, server.py ~L5160): changed to standard differential override. The FIRST active upline (direct sponsor) now earns their FULL cumulative rank % (V4→5.75%, V5→6.5%, …), and each higher active upline earns only the increment above the %-already-claimed below them. Removed the old `step_lower=max(highest, prev_pct)` logic that paid the direct sponsor only their tiny rank-step (0.75%) and sent the lower slice to company reserve. Unpaid budget (12% − highest active %) still → company_reserve (compression). Verified by simulation: direct V4=5.75%, chain V4→V6→V10 = 5.75+1.75+4.5 = full 12%.
- REVENUE HISTORY REWRITE (`/api/revenue/income`, server.py): was a single merged list capped at 400 → high-volume team commission/royalty records buried older trading-profit dates (user saw only 1 date). Now:
  - Summary (all/categories/trend) computed via MongoDB AGGREGATION ($dateFromString + $dateToString tz +05:30, $regexFind for royalty level) — accurate & fast for ANY volume (thousands/lakhs), DB does the grouping not Python.
  - History is CURSOR-PAGINATED (`?tab=&date=&cursor=&limit=`, limit floored 10/capped 200) and SERVER-SIDE FILTERED per tab (trading_profit→transactions; trading_commission/royalty/direct/bot_difference/support/bonanza→bot_transactions; global_N→royalty note regex `Level\s*N\b`). Nothing is ever dropped — client calls with `next_cursor` to reach every record; each page stays small so app stays smooth. Summary returned only on page 1 (no cursor) to keep "load more" light.
  - Helpers added: INCOME_KINDS, _income_cat_of, _income_day_range, _income_txn_query, _income_summary, _income_history_page.
- FRONTEND (Revenue.jsx): per-tab paginated fetch via buildUrl(), summary from page 1, "Load more" button (data-testid=income-load-more), skeleton loading state (income-loading), refs-based 25s poll of page 1 only when user hasn't paged down. Removed old 400-list client filter + slice(0,100). Calendar date picker still works (passes &date=). trading_profit still day-grouped.
- VERIFIED (preview, admin seeded 15 sells/500 comm/300 royalty L2+L5/20 direct/10 bonanza + 1200-today starvation test): page1 all→60 rows has_more, summary cats correct (global_2/global_5 split, trading_commission 50 today/57 total), tab=trading_profit→only trading_profit, tab=global_5→only level-5 royalty, bonanza full cursor walk reaches all 10, date filter works, summary present only on page1. UI screenshot: All + Trading Commission tabs render with Today/Total cards + Load more. Frontend compiled clean (Revenue.jsx no errors).
- NOTE: both fixes apply to NEW records going forward; old commission records NOT recomputed (would need explicit approval). Not yet deployed to production — user to deploy via Save to Github + git pull/yarn build/restart tradeskill-backend.

## 2026-12-02 — CRITICAL DCA fix: safety-order trigger anchored to LAST BUY PRICE (was blended avg)
- USER RULE: next safety order should fire drop% below the LAST FILLED price ("jahan last call buy hua, wahaan se 2-3% gire to agla call"). Deeper calls should space DOWNWARD as price falls.
- BUG (server.py `_bot_tick` ~L3665): live DCA trigger was `next_buy = avg_price * (1 - drop%)` — anchored to the BLENDED AVERAGE, which always sits ABOVE the last fill. So every safety order fired HIGHER than intended → all calls bunched in the top price band → "fund saara upar hi engage ho gaya." (The DISPLAY ladder `_compute_dca_ladder` already chained from last_buy_price correctly — hence the user's confusion: display said one thing, live trading did another.)
- FIX: anchor to last_buy_price: `_dca_anchor = last_buy_price if >0 else avg_price; next_buy = _dca_anchor * (1 - drop%)`. Now live engine matches the displayed ladder AND the user's rule. Execution-time stored next_buy_price (L2915 etc) already used the last fill, so now fully consistent.
- IMPACT demo (config 1,1,1,1,2,2,2,3,3,4,4,5,5,6,6,7,7,8% @ $800, equal amounts): OLD avg-anchored → by C18 trigger $694 (all 18 calls in top ~13%). NEW last-buy-anchored → C18 at $398 (calls spread over full 50% range, matching config). Verified by script.
- Applies to NEW safety orders going forward; positions already filled are unchanged. Backend healthy after change. Not yet deployed to production — user to deploy.

## 2026-12-02 — DCA trigger fully anchored to LAST BUY PRICE (developer directive, all paths)
- Confirms/extends the earlier _bot_tick fix. Developer instruction: every margin call % must be based on the LAST EXECUTED call's entry price, not the whole-position average.
- Live tick (server.py ~3695) already anchors next_buy to last_buy_price (verified by synthetic test earlier). _execute_trade BUY branches (2937/3044/3298/3455) store next_buy = THIS order's fill price × (1-drop) — correct (the `avg_price` var there is _parse_fill's per-order fill price, not blended).
- Fixed the remaining DISPLAY-SYNC paths that were still using the BLENDED average, so the shown next-buy == the actual trigger: (a) Trade Settings edit while in position (~1986) now anchors to existing.last_buy_price; (b) manual re-average/"Average" action (~2283) anchors to fresh.last_buy_price; (c) get_bot enrichment fallback (~1864) now anchors to last_buy_price and uses the margin-call drop% (was avg_price × buy_in_callback).
- Manual Edit-Position path (2026/2033) already consistent (sets last_buy_price = new_avg = anchor).
- Syntax OK, backend healthy. Display ladder (_compute_dca_ladder) already chains from last_buy_price. Not yet deployed to production.

## 2026-12-02 — Re-armed sub-bins show their OWN real re-buy price + TP% (per-call)
- User wants each re-armed sub-bin (C5, C6 …) that booked profit to show exactly where IT will re-buy, not a generic number.
- Backend get_bot enrichment (server.py ~1932): added merged["rearm_subs"] — every FLAT sub-position with its real re-buy price = band_low × (1 + buy_in_callback%), where band_low = live tracked dip (reentry_low) if dipping else the sub's own entry0. Includes call, ceiling, tp_pct, cycles. Sorted by rebuy_price desc.
- Frontend TradingPair.jsx rearmLevels: now prefers real bot.rearm_subs[i].rebuy_price + tp_pct (positional), geometric reconstruction only as fallback. Re-armed card now shows "re-buy ≤ <price>", "TP +X%", and % above/below current.
- Verified via real API (admin TESTZEC: C5 flat reentry_low 812 → re-buy 813.62; C6 flat no-dip → entry0 833 → 834.67; each with ceiling + TP). Backend+frontend compiled clean. Not yet deployed to production.

## 2026-12-02 — Auto-Trigger Ladder: single top-reference drop% (consistent line-by-line)
- User: re-armed section % was reversed (C9 -10% big at top, C13 -0.5% small at bottom) vs pending (grows downward) — looked confusing.
- Fix (TradingPair.jsx): added shared `ladderTop` = highest price across re-armed + pending rungs; `dropFromTop(p)` measures every card's drop% from that ONE reference. Re-armed cards now show "-X% · re-buy on dip · TP +Y%" and pending cards use dropFromTop too. Result: drop% grows steadily 0%→~25% top→bottom across the whole ladder, never reverses. Compiled clean.

## 2026-12-02 (cont-fork): Auto-Trigger Ladder — show FULL configured count, clean descending
- User: margin config = 20 (or 25/30) safety orders, but ladder showed only 15; wanted deeper new rungs below C15 so total always = configured limit. Earlier the "minus"/re-armed (above-current) cards were confusing and were removed.
- Fix (TradingPair.jsx, display-only): ladder no longer driven by backend dca_ladder / margin_call_count (which counts recycled calls and shrank pending rungs). Now builds rungs for levels heldDepth+1 .. mcLimit, chaining geometrically from last_buy_price (fallback avg/current) using each level's margin_config drop% + multiplier/amount — mirrors backend _compute_dca_ladder formula. Total displayed = held + (mcLimit - heldDepth) = mcLimit always. Each card: "-N% drop · $amt · Total $x", C(heldDepth+1)..C(mcLimit) in strict descending price order.
- Removed dead code: rearmLevels/rearmCount block, unused ladder/anchor/nextDrop vars.
- Verified: frontend compiles clean (24 pre-existing warnings). Runtime browser validation on live bot data pending user deploy.
- Deploy: frontend build → git pull + yarn build + nginx reload.

## 2026-12-02 (cont-fork): Ladder card ab cumulative % from entry dikhata hai
- User: har card par entry (C1) se cumulative total drop% chahiye (C1=2%, C2=4% ... C10=20% jab har step 2%), na ki sirf per-step.
- Fix (TradingPair.jsx): ladder builder me cumDrop = sum of per-step drops from level 1..lvl (held levels bhi pre-summed). Card subtitle ab: "-N% step · -M% from entry · $amt". Per-step aur cumulative dono visible.
- Verified: clean compile. Runtime verification user deploy ke baad pending.

## 2026-12-03 (cont-fork): SBM "Order Entry" ab REAL buy price dikhata hai ($893 bug fix)
- User (ZEC, prod screenshot): Initial Safety Orders card par Entry = $893 dikh raha tha jabki ZEC 1 week me $893 gaya hi nahi (max ~$881). Cause: _sub_position_breakdown Entry + C1..C4 ko geometric drops reverse karke RECONSTRUCT karta tha; SBM recycling ne inflated base diya.
- Fix: get_bot ab current cycle ke REAL executed buy fills nikalta hai — latest "first_buy" bot_event = cycle start, uske baad ke pehle sbm_start BUY transactions (price) = Entry + C1..C(sbm_start-1). Ye initial_fills _sub_position_breakdown ko paas hote hain; base + initial level entries ab ACTUAL fill price use karte hain (filled orders). Pending/future levels abhi bhi last real price se reconstruct hote hain. Graceful fallback to reconstruction agar event/txn na mile.
- Verified: synthetic test (Entry 900.57 reconstructed → 878.0 real); live API /bots/ZECUSDT (admin demo) 200 OK, Entry real fill dikhata hai, no 500.
- Files: server.py _sub_position_breakdown (initial_fills param) + get_bot (fetch fills). Frontend Trades.jsx already reads entry_price — no change needed.
- Deploy: backend restart (+ frontend harmless). git pull + restart tradeskill-backend.

## 2026-12-03 (cont-fork b): SBM initial ladder — Entry hamesha highest (C1 > Entry fix)
- User (admin/emergent test ID, ZEC): Entry $800.56 par C1 $802.93 dikh raha tha (C1 > Entry) — DCA me galat, Entry hamesha top hona chahiye. Cause: real fills chronological order me the; test/bounce ki wajah se 2nd buy pehle se upar fill hua.
- Fix (get_bot): initial_fills ab price DESCENDING sort hote hain -> Entry = highest real fill, C1/C2 ghatate kram me. Real DCA bot me order already descending hota hai (no change); out-of-order test data me bhi clean ladder.
- Verified: live API /bots/ZECUSDT -> Entry $802.93 >= C1 $800.56 >= C2 $780.99 >= C3 $757.56 (descending). No 500.

## 2026-12-03 (cont-fork c): Executed orders ab apna REAL $ amount rakhte hain (config edit par change nahi)
- User: C1..C8 agar $50 pe buy hue the, to config me amount $20/$10 karne par bhi un filled orders ko $50 hi dikhana chahiye (jo Binance pe actual buy hua); sirf pending (C9+) ko naya $20. Abhi har jagah naya amount dikh raha tha.
- Fix: initial_fills ab {price, amount, qty} rakhte hain (real transaction se). _sub_position_breakdown executed initial orders (Entry + C1..C sbm_start-1) ke liye REAL amount+qty use karta hai; pending levels current config (first_buy x multiplier) use karte hain. Sub-bins (>=sbm_start) pehle se sp.amount (real) use karte the — unchanged.
- Verified: synthetic (config $20, executed Entry-C3 = $50 frozen, pending C4+ = $20) + live API /bots/ZECUSDT real amounts dikhata hai, no 500.
- Files: server.py _sub_position_breakdown + get_bot (fetch price+amount+quantity). Frontend reads amount_usdt — no change.

## 2026-12-03 (cont-fork d): Flat sub-bin re-buy ab CURRENT config amount leta hai
- User: agar sub (e.g. C8) pehle $50 pe bana, profit book karke flat ho gaya, aur beech me config amount $20 kar diya — to re-buy $20 (naya config) se hona chahiye, purana $50 nahi.
- Pehle: _bot_tick FLAT re-buy block stored sp.amount ($50) use karta tha.
- Fix (_bot_tick): re-buy ab rebuy_amt = first_buy x _get_margin_rule(bot, sp_call-1).multiplier (CURRENT config) use karta hai; sp.amount bhi naye value par update hota hai taaki SBM card naya amount dikhaye.
- Verified: syntax + synthetic (config $20 -> C8 re-buy $20, pehle $50 tha). Live re-buy deploy ke baad effect me aayega.

## 2026-12-03 (cont-fork e): Ladder anchor fix — next call ab deepest EXECUTED entry se exactly 1 step neeche
- User (ZEC): C10 entry $781.93, par next pending C11 $766.49 dikha raha tha (~2% gap) jabki config 1% hai; C11 ~$774 (1% below C10) hona chahiye tha. Label "-1% step" sahi tha, price galat.
- Cause (TradingPair.jsx ladder builder): anchor = bot.last_buy_price, jo sub-bin fills/level offset ki wajah se deepest executed order ke displayed entry se match nahi karta tha -> ek extra step shift.
- Fix: anchor ab sub_positions_detail me se DEEPEST filled order ka real entry_price hai; pending loop us level ke theek baad se start hota hai (startLevel+1). Ab C(n+1) = C(n)_entry x (1 - configured drop%).
- Verified: live API ZECUSDT -> deepest C3 $757.56, next C4 = $734.83 (= 757.56 x 0.97, exactly 1 step; pehle last_buy_price $780.99 se galat anchor hota tha). Frontend clean compile.

## 2026-12-03 (cont-fork f): CRITICAL — engine DCA anchor = deepest HELD order (display==engine, call now fires)
- User (live tradeskill.in ZEC): C11 trigger $774.11 displayed; price fell ~1.9% below it with buy_in_callback 0.1% green bounce, but engine did NOT buy. Everything looked crossed but no fill.
- Root cause: _bot_tick anchored next_buy on bot.last_buy_price. In Sub-Bin Mode a shallower sub-bin re-buy overwrites last_buy_price, so the engine's REAL trigger diverged from the displayed ladder (which anchors on deepest executed entry). Engine's real trigger sat lower/elsewhere -> price never crossed the ENGINE's trigger -> no buy, while UI showed it crossed.
- Fix: new _dca_anchor_price(bot) = min(buy_price of currently HELD sub_positions); fallback last_buy -> avg. Used in BOTH _bot_tick (live trigger) and get_bot (shown next_buy). Now engine trigger == displayed ladder == deepest held order x (1-drop%). Matches user rule and the frontend ladder anchor.
- Verified: synthetic (deepest held 781.93 w/ polluted last_buy 795 + flat sub -> anchor 781.93, C11 774.11) + live API ZECUSDT (next_buy 736.43 = deepest held 759.21 x 0.97), no 500.
- Files: server.py (_dca_anchor_price helper, _bot_tick anchor, get_bot next_buy). No frontend change.
- Deploy: git pull + restart tradeskill-backend (frontend build harmless).

## 2026-12-03 (cont-fork g): SBM card ab REAL call number dikhata hai (executed deep calls chhup nahi rahe)
- User (admin concern): ek user ke bot ne sub-position buy ki (balance se), par SBM card me wo dikhi nahi; card C10 par ruk raha tha jabki C11/C12 bhi executed the. Admin ko asli executed calls ka pata hona zaroori (warna loss).
- Root cause: _sub_position_breakdown sub-bins ko disp_level = sbm_start+idx (resequenced) se label karta tha. Beech ke calls flat (sold) hone par deeper held calls (C11/C12) lower labels (C9/C10) par collapse ho jaate the -> card C10 par ruka dikhta tha, real executions chhup jaate the.
- Fix: disp_level ab REAL call number (sp['call']) use karta hai. Holding subs apne true call (C9, C11, C12 ...) se dikhte hain, gaps ke saath (flat wale absent). Count/badge unchanged (sirf label truthful).
- Verified: synthetic (C5,C6 flat + C9-C12 holding -> cards C9,C10,C11,C12 real_call match) + syntax + restart. Frontend C${level} label + is_subbeam split -> no frontend change.
- Deploy: git pull + restart tradeskill-backend.

## 2026-12-03 (cont-fork h): SBM sub cards — ONLY executed (held) subs, real call, any depth (C100)
- User clarify: pending/projected cards NAHI chahiye. Sirf jab call ACTUALLY buy ho tab uska card bane (C11 buy -> C11 card; C12 buy -> C12 card), real call number se, C100 tak.
- Reverted the "projected cards up to limit" change. _sub_position_breakdown sub-bin section ab sirf holding subs (real call number) dikhata hai; flat/sold subs nahi (re-buy par auto wapas). Depth unlimited (sub_positions pe based).
- Verified: synthetic (holding C10,C11,C50,C100 + flat C12 -> cards C10,C11,C50,C100; C12 absent) + syntax + restart. No frontend change.

## 2026-12-03 (cont-fork i): SBM cards — clean SEQUENTIAL numbering (no gaps, no duplicates)
- User (video): SBM card me numbers me gaps the (C5 ke baad C7, phir C12, C16) aur ek duplicate C4 — confusing. Chahiye: ek-ke-neeche-ek serial (C4,C5,C6...), aur jab koi call complete ho to neeche wala uski jagah le (C5 done -> C6 becomes C5).
- Fix: sub-bin disp_level wapas sbm_start+idx (sequential resequence by price). Held subs contiguous C4,C5,C6... dikhte hain; real engine call `real_call` me preserved. No gaps, no duplicates.
- Verified: synthetic (real calls 4,5,7,8,12,16 -> display C4-C9 contiguous, no gaps/dupes) + syntax + restart. No frontend change (uses level).

## 2026-12-03 (cont-fork j): "Why not buying" wajah ab visible (insufficient-balance banner with open position)
- User (live ZEC): C12-C16 executed ho gaye par C17 par ruk gaya (price C17-C19 se neeche phir bhi no buy). Classic sign: wallet balance C16 ke baad khatam -> C17 ke liye paisa nahi -> engine stop_reason "Insufficient balance for DCA" set karke retry karta hai.
- Root UI gap: stop_reason/last_trade_error banner sirf !hasPos (no position) par dikhta tha. Bot ke paas position hone par wajah CHHUPI rehti thi -> user ko lagta "bug hai, buy nahi ho raha".
- Fix: Trades.jsx banner ab position hone par bhi dikhta hai ("Next order on hold: ..."). TradingPair.jsx (Live Position) ladder ke upar naya red banner "Next buy on hold: <reason>" (data-testid lp-stop-reason).
- Verified: frontend clean compile. Ab insufficient-balance / last error user ko turant dikhega. No backend change.
