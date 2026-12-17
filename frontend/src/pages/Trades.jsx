import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, BookOpen, ChevronRight, CalendarDays, MoreVertical, ArrowRight, ArrowLeft, RefreshCw, Send, TrendingUp, TrendingDown, Database, HelpCircle, Link2, Layers, Target, CheckCircle2, Clock, X, AlertTriangle, Lock } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { fmtNum } from "@/lib/format";
import CoinIcon from "@/components/CoinIcon";
import useBinanceStream from "@/hooks/useBinanceStream";

const CARD = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  boxShadow: "0 1px 6px rgba(0,0,0,0.04)",
};

const fmtD = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" }).toUpperCase();
};

const fmtPrice = (v) => {
  if (!v) return "—";
  const d = v >= 100 ? 2 : v >= 1 ? 4 : v >= 0.01 ? 4 : 6;
  return "$" + v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
};

const GRAD = "linear-gradient(90deg, #2563EB, #10B981)";
// Sub-Beam Mode begins at the 5th safety order; calls 1-4 only build the average.

/* Confirmation popup — Sell / One Shot / Cycle sab isi se */
function ConfirmModal({ open, title, desc, confirmLabel, danger, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.45)", touchAction: "manipulation" }} onClick={onCancel} data-testid="confirm-modal">
      <div className="w-full max-w-sm rounded-2xl p-5" style={{ background: "var(--surface)", boxShadow: "0 10px 40px rgba(0,0,0,0.25)" }} onClick={(e) => e.stopPropagation()}>
        <div className="font-display font-black text-lg" style={{ color: "var(--ink)" }}>{title}</div>
        <div className="text-[13px] leading-relaxed mt-2" style={{ color: "var(--text)" }}>{desc}</div>
        <div className="flex gap-2.5 mt-5">
          <button
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl text-[13px] font-black select-none"
            style={{ background: "var(--surface-3)", color: "var(--ink)", touchAction: "manipulation" }}
            data-testid="confirm-cancel"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 py-2.5 rounded-xl text-[13px] font-black text-white select-none"
            style={{ background: danger ? "#DC2626" : GRAD, touchAction: "manipulation" }}
            data-testid="confirm-yes"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function AverageModal({ open, symbol, sym, onConfirm, onCancel }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [amt, setAmt] = useState("");
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (!open) { setData(null); setAmt(""); setConfirming(false); return; }
    setLoading(true);
    api.get(`/bots/${symbol}/average-preview`)
      .then(({ data }) => { setData(data); setAmt(data.suggested_buy ? String(data.suggested_buy) : ""); })
      .catch((e) => { toast.error(e?.response?.data?.detail || "Could not load"); onCancel(); })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, symbol]);
  if (!open) return null;

  const buy = parseFloat(amt) || 0;
  const live = data?.live_price || 0;
  const qty = data?.position_qty || 0;
  const avg = data?.current_avg_price || 0;
  const suggested = data?.suggested_buy || 0;
  const neg = data && data.current_loss < 0;
  const addQty = buy > 0 && live > 0 ? buy / live : 0;
  const newQty = qty + addQty;
  const newAvg = newQty > 0 ? (qty * avg + buy) / newQty : avg;
  const newPosVal = newQty * live;         // position value at live price after buy
  const newLossPct = newAvg > 0 ? ((live - newAvg) / newAvg) * 100 : 0;
  const newNeg = newLossPct < 0;
  const costBasis = qty * avg + buy;        // total invested after this buy
  const estPnl = newPosVal - costBasis;     // P&L at current live price after buy
  const estPnlPct = costBasis > 0 ? (estPnl / costBasis) * 100 : 0;
  const estNeg = estPnl < 0;
  const qtyDec = newQty >= 1000 ? 2 : newQty >= 1 ? 4 : 6;
  const canStart = buy >= 10 && !busy;
  const PCTS = [25, 50, 75, 100];
  const pctAmount = (p) => Math.round((suggested * p) / 100 * 100) / 100;
  const activePct = suggested > 0 ? PCTS.find((p) => Math.abs(buy - pctAmount(p)) < 0.01) : null;

  const start = async () => {
    if (!canStart) return;
    setBusy(true);
    const tid = toast.loading(`Averaging ${sym}...`);
    try {
      const { data: r } = await api.post(`/bots/${symbol}/average`, { amount: buy });
      toast.success(`${sym} averaged · New Avg ${fmtPrice(r.new_avg_price)}`, { id: tid });
      onConfirm();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Average failed", { id: tid });
      setBusy(false);
    }
  };

  const Row = ({ l, v, c }) => (
    <div className="flex items-center justify-between">
      <span className="text-[12.5px] font-semibold" style={{ color: "var(--text-mute)" }}>{l}</span>
      <span className="text-[13.5px] font-black tabular-nums" style={{ color: c || "var(--ink)" }}>{v}</span>
    </div>
  );

  return (
    <>
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.45)", touchAction: "manipulation" }} onClick={onCancel} data-testid="average-modal">
      <div className="w-full max-w-sm rounded-2xl p-5" style={{ background: "var(--surface)", boxShadow: "0 10px 40px rgba(0,0,0,0.25)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <TrendingUp size={18} style={{ color: "#2563EB" }} />
          <div className="font-display font-black text-lg" style={{ color: "var(--ink)" }}>Average {sym}</div>
        </div>
        {loading || !data ? (
          <div className="py-8 text-center text-sm" style={{ color: "var(--text-mute)" }}>Loading…</div>
        ) : (
          <>
            {/* current state */}
            <div className="mt-4 space-y-2.5">
              <Row l="Current Avg Price" v={fmtPrice(avg)} />
              <Row l="Current Loss" v={`${neg ? "-" : "+"}$${fmtNum(Math.abs(data.current_loss), 2)} (${fmtNum(data.current_loss_pct, 2)}%)`} c={neg ? "var(--bad)" : "var(--good)"} />
              <Row l="Current Position" v={`$${fmtNum(qty * live, 2)}`} />
            </div>

            {/* quick % chips — suggested amount ke 4 bhaag */}
            {suggested > 0 && (
              <div className="mt-4">
                <div className="text-[12px] font-bold mb-1.5" style={{ color: "var(--text-mute)" }}>Quick Select</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {PCTS.map((p) => {
                    const on = activePct === p;
                    return (
                      <button
                        key={p}
                        onClick={() => { setConfirming(false); setAmt(String(pctAmount(p))); }}
                        className="py-2 rounded-lg text-[12px] font-black select-none"
                        style={on
                          ? { background: GRAD, color: "#fff", touchAction: "manipulation" }
                          : { background: "var(--surface-3)", border: "1px solid var(--border)", color: "var(--ink)", touchAction: "manipulation" }}
                        data-testid={`average-pct-${p}`}
                      >
                        {p}%
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* editable / custom amount */}
            <div className="mt-3">
              <label className="text-[12px] font-bold" style={{ color: "var(--text-mute)" }}>Buy Amount (USDT) · Custom</label>
              <input
                type="number" inputMode="decimal" value={amt}
                onChange={(e) => { setConfirming(false); setAmt(e.target.value); }}
                className="w-full mt-1 rounded-xl px-3 py-2.5 text-[15px] font-black tabular-nums outline-none"
                style={{ background: "var(--surface-3)", border: "1px solid var(--border)", color: "var(--ink)" }}
                data-testid="average-amount-input"
              />
              <div className="text-[10.5px] mt-1" style={{ color: "var(--text-mute)" }}>
                Suggested (100%) ${fmtNum(suggested, 2)} · buys from your exchange balance
              </div>
            </div>

            {/* live preview after buy */}
            <div className="mt-4 pt-3 space-y-2.5" style={{ borderTop: "1px dashed var(--border)" }}>
              <div className="text-[11px] font-black uppercase tracking-wide" style={{ color: "#2563EB" }}>After This Buy</div>
              <Row l="New Position" v={`$${fmtNum(newPosVal, 2)}`} />
              <Row l="New Avg Price" v={fmtPrice(newAvg)} c="var(--ink)" />
              <Row l="Estimated P&L at Live Price" v={`${estNeg ? "-" : "+"}$${fmtNum(Math.abs(estPnl), 2)} (${fmtNum(estPnlPct, 2)}%)`} c={estNeg ? "var(--bad)" : "var(--good)"} />
              <Row l="Recovery Price" v={fmtPrice(newAvg)} />
            </div>
            <div className="text-[10px] mt-2 leading-relaxed" style={{ color: "var(--text-mute)" }}>
              This is an estimated value. Final price may vary based on market and executed order.
            </div>

            <div className="flex gap-2.5 mt-4">
              <button onClick={onCancel} className="flex-1 py-2.5 rounded-xl text-[13px] font-black select-none" style={{ background: "var(--surface-3)", color: "var(--ink)", touchAction: "manipulation" }} data-testid="average-cancel">Cancel</button>
              <button onClick={() => canStart && setConfirming(true)} disabled={!canStart} className="flex-1 py-2.5 rounded-xl text-[12px] font-black text-white select-none tracking-wide" style={{ background: canStart ? GRAD : "#9CA3AF", touchAction: "manipulation" }} data-testid="average-start">START AVERAGE BUY</button>
            </div>
            <div className="text-[10.5px] mt-2 text-center" style={{ color: "var(--text-mute)" }}>
              Min $10 · new average becomes the base, Safety Call restarts at C1
            </div>
          </>
        )}
      </div>
    </div>

    {/* Dedicated "Confirm Average Buy" dialog */}
    {confirming && data && (
      <div className="fixed inset-0 z-[110] flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.55)", touchAction: "manipulation" }} onClick={() => !busy && setConfirming(false)} data-testid="average-confirm-dialog">
        <div className="w-full max-w-sm rounded-2xl p-6" style={{ background: "var(--surface)", boxShadow: "0 10px 40px rgba(0,0,0,0.3)" }} onClick={(e) => e.stopPropagation()}>
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-full flex items-center justify-center" style={{ border: "2.5px solid #2563EB", background: "rgba(37,99,235,0.08)" }}>
              <HelpCircle size={34} style={{ color: "#2563EB" }} strokeWidth={2.4} />
            </div>
          </div>
          <div className="text-center font-display font-black text-xl mt-4" style={{ color: "var(--ink)" }} data-testid="average-confirm-title">Confirm Average Buy</div>
          <div className="text-center text-[14px] leading-relaxed mt-2" style={{ color: "var(--text)" }} data-testid="average-confirm-text">
            Are you sure you want to buy <b>{buy.toFixed(2)} USDT</b> more on {sym}/USDT for averaging?
          </div>

          <div className="mt-4 rounded-xl p-3.5 space-y-2.5" style={{ background: "var(--surface-3)", border: "1px solid var(--border)" }}>
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-semibold" style={{ color: "var(--text-mute)" }}>Additional Amount</span>
              <span className="text-[13.5px] font-black tabular-nums" style={{ color: "var(--ink)" }}>{buy.toFixed(2)} USDT</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-semibold" style={{ color: "var(--text-mute)" }}>Estimated New Average</span>
              <span className="text-[13.5px] font-black tabular-nums" style={{ color: "var(--ink)" }}>{fmtNum(newAvg, newAvg >= 100 ? 2 : 4)} USDT</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-semibold" style={{ color: "var(--text-mute)" }}>Estimated New Quantity</span>
              <span className="text-[13.5px] font-black tabular-nums" style={{ color: "var(--ink)" }}>{fmtNum(newQty, qtyDec)} {sym}</span>
            </div>
          </div>

          <div className="flex gap-2.5 mt-5">
            <button onClick={() => setConfirming(false)} disabled={busy} className="flex-1 py-3 rounded-xl text-[14px] font-black select-none" style={{ background: "var(--surface-3)", border: "1px solid var(--border)", color: "var(--ink)", touchAction: "manipulation" }} data-testid="average-confirm-no">Cancel</button>
            <button onClick={start} disabled={busy} className="flex-1 py-3 rounded-xl text-[14px] font-black text-white select-none" style={{ background: "#2563EB", opacity: busy ? 0.7 : 1, touchAction: "manipulation" }} data-testid="average-confirm-yes">{busy ? "Confirming…" : "Confirm"}</button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}

/* Sub-Beam Mode (SBM) — detailed view of active sub-positions + targets */
// Module-level cache for SBM detail so reopening/prefetched cards render instantly.
const sbmCache = {};

function SBMModal({ open, symbol, sym, livePrice = 0, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = (bg = false) => {
    if (!bg) setLoading(true);
    api.get(`/bots/${symbol}`)
      .then(({ data }) => { sbmCache[symbol] = data; setData(data); })
      .catch((e) => { if (!bg) { toast.error(e?.response?.data?.detail || "Could not load Sub-Beam data"); onClose(); } })
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    if (!open) return;
    const cached = sbmCache[symbol];
    if (cached) { setData(cached); setLoading(false); load(true); }  // instant from cache, refresh in bg
    else { setData(null); load(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, symbol]);
  if (!open) return null;

  const avg = data?.avg_price || 0;
  const qty = data?.position_qty || 0;
  const mcCount = data?.margin_call_count || 0;
  const mcLimit = data?.margin_call_limit || 0;
  const hasPos = qty > 0 && avg > 0;

  // Full per-sub-position breakdown (entry price, size, TP target) from backend
  const levels = data?.sub_positions_detail || [];
  const subStart = data?.sub_position_start || 5;
  const curPx = livePrice > 0 ? livePrice : (data?.current_price || 0);
  const initialLevels = levels.filter((l) => !l.is_subbeam);
  const beamLevels = levels.filter((l) => l.is_subbeam);
  // Initial Safety Orders average + where the averaged block sells (whole-position TP).
  // These orders don't sell individually — they average together, so show ONE combined
  // average + sell price instead of scary per-order loss numbers.
  const initFilled = initialLevels.filter((l) => l.filled && l.qty > 0 && l.entry_price > 0);
  const initQty = initFilled.reduce((s, l) => s + l.qty, 0);
  const initAvg = initQty > 0 ? initFilled.reduce((s, l) => s + l.entry_price * l.qty, 0) / initQty : 0;
  // --- Reconcile each card's live P&L so the cards SUM to the true Total P&L
  //     (position_qty × (live − avg cost) = the top header). Initial Safety Orders
  //     are AVERAGED: they share ONE real cost basis, so each shows its share at that
  //     shared base average (adding each call's own-entry loss would double-count
  //     coins already scalped). Sub-bins are independent → own entry.
  const _subFilled = beamLevels.filter((l) => l.filled && l.qty > 0 && l.entry_price > 0);
  const _subQty = _subFilled.reduce((s, l) => s + l.qty, 0);
  const _subCost = _subFilled.reduce((s, l) => s + l.qty * l.entry_price, 0);
  const baseQty = Math.max(0, qty - _subQty);
  // EXACT cost basis from the REAL reconstructed base fills (own entry × qty). The
  // engine's blended avg_price can drift after sub-bin sells/recycles, which made the
  // header (qty×avg) disagree with the SUM of the per-call cards. Using the real fills
  // makes Total Portfolio P&L == exactly the sum of the cards below. Falls back to the
  // engine avg only when the reconstructed fills don't reconcile with the held qty.
  const realInitCost = initFilled.reduce((s, l) => s + l.entry_price * l.qty, 0);
  const realInitPnl = initFilled.reduce((s, l) => s + (curPx - l.entry_price) * l.qty, 0);
  // TRUST the real reconstructed base fills (Entry..C{start-1}) whenever present — same
  // authority the engine uses for the base TP. The blended avg (qty×avg) drifts FAR below
  // the real base cost after many sub trades, which made the header show a fake +profit
  // while the base calls were actually at a loss. Only fall back to blended if no fills.
  const initReconOk = realInitCost > 0 && initQty > 0;
  const baseCost = initReconOk ? realInitCost : Math.max(0, qty * avg - _subCost);
  const baseAvg = initReconOk ? realInitCost / initQty : (baseQty > 1e-9 ? baseCost / baseQty : (initAvg || 0));
  const basePortion = !hasPos ? 0 : (initReconOk ? realInitPnl : baseQty * curPx - baseCost);
  // Sub-bins combined floating P&L (each at its OWN entry) — fully independent of base.
  const subPnlTotal = _subFilled.reduce((s, l) => s + (curPx - l.entry_price) * l.qty, 0);
  const wtp = data?.whole_take_profit_ratio || 0;
  const initSell = initAvg > 0 ? initAvg * (1 + wtp / 100) : 0;
  // Sub-Beam positions only start from `subStart` (5th order). Calls 1..4 only average.
  const beamFilled = beamLevels.filter((l) => l.sub_state === "holding").length;
  const beamTotal = Math.max(beamFilled, beamLevels.length, Math.max(0, mcLimit - (subStart - 1)));
  const beamActive = hasPos && beamFilled > 0;
  const VIOLET = "#7C3AED";

  const botMode = data?.trade_mode || "cycle";
  const switchMode = async (m) => {
    if (busy || botMode === m) return;
    setBusy(true);
    const tid = toast.loading(m === "oneshot" ? "Switching to One Shot..." : "Switching to Cycle...");
    try {
      await api.post(`/bots/${symbol}/mode`, { mode: m });
      toast.success(m === "oneshot" ? "One Shot mode ON" : "Cycle mode ON", { id: tid });
      load();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Could not switch mode", { id: tid });
    } finally { setBusy(false); }
  };
  const sellSub = async (callNum) => {
    if (busy) return;
    setBusy(true);
    const tid = toast.loading(`Selling Sub-Position ${callNum}...`);
    try {
      const { data: r } = await api.post(`/bots/${symbol}/sub/${callNum}/sell-now`);
      const p = r.profit || 0;
      toast.success(`Sub-Position ${callNum} sold · P&L ${p >= 0 ? "+" : ""}$${fmtNum(p, 2)}`, { id: tid });
      // Optimistic: drop the sold card from the view INSTANTLY so the UI reacts
      // immediately; the authoritative refresh then runs in the background.
      setData((d) => d && Array.isArray(d.sub_positions_detail)
        ? { ...d, sub_positions_detail: d.sub_positions_detail.filter((l) => Number(l.real_call) !== Number(callNum)) }
        : d);
      load(true);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Sell failed", { id: tid });
    } finally { setBusy(false); }
  };

  // One sub-position card. `beam` = true -> violet Sub-Beam styling, else slate safety-order styling.
  // Each sub-position rendered like a Trade-screen coin card (same size/style).
  const LevelCard = ({ lv, beam }) => {
    const accent = beam ? VIOLET : "#2563EB";
    const borderCol = lv.filled ? (beam ? "rgba(124,58,237,0.6)" : "#2563EB") : "var(--border)";
    const dot = lv.filled ? "var(--good)" : "#9CA3AF";
    // Each card shows its OWN real P&L against its OWN buy price — base calls were
    // bought at DIFFERENT prices, so both the $ and the % differ per card and stay
    // internally consistent (same sign/colour). Sub-bins already use own entry.
    const hasPnl = lv.filled && lv.qty > 0 && lv.entry_price > 0 && curPx > 0;
    const pnl = !hasPnl ? 0 : (curPx - lv.entry_price) * lv.qty;
    const pnlPct = !hasPnl ? 0 : (curPx / lv.entry_price - 1) * 100;
    const up = pnl >= 0;
    // Is THIS card the next call whose drop% target just got hit? Then the bot is
    // "processing" — armed and waiting for a buy_in_callback% green bounce before it
    // buys. (Engine already behaves this way; this only surfaces the state.)
    const _buyCb = Number(data?.buy_in_callback || 0.25);
    const _buyTrig = Number(lv.buy_trigger || 0) || Number(data?.dca_recover_trigger_price || 0);
    const isNextArmed = !!lv.armed_buy;
    const borderColFinal = isNextArmed ? "#3b82f6" : borderCol;
    const dotFinal = isNextArmed ? "#3b82f6" : dot;
    return (
      <div className="rounded-xl px-3 py-2.5" style={{ ...CARD, border: `1.5px solid ${borderColFinal}` }} data-testid={`sbm-level-${lv.level}`}>
        {/* header — coin icon + title + status (mirrors trade card) */}
        <div className="flex items-center gap-2.5">
          <CoinIcon symbol={sym} size={34} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[14px] font-black leading-tight min-w-0" style={{ color: "var(--ink)" }}>
              <span className="truncate">{sym}/USDT <span style={{ color: "var(--good)" }}>[ {lv.level === 0 ? "Entry" : `C${lv.level}`} ]</span></span>
              {beam && lv.cycles > 0 && (
                <span className="shrink-0 whitespace-nowrap flex items-center gap-0.5 text-[11px] font-black px-2 py-0.5 rounded-md" style={{ background: "rgba(124,58,237,0.12)", color: VIOLET }} data-testid={`sbm-cycles-${lv.level}`}>
                  <RefreshCw size={11} strokeWidth={3} /> {lv.cycles}x
                </span>
              )}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wide mt-0.5" style={{ color: "var(--text-mute)" }}>
              {botMode === "oneshot" ? "ONE SHOT" : "CYCLE"} ·{" "}
              <span style={{ color: isNextArmed ? "#3b82f6" : (lv.filled ? (beam ? VIOLET : "var(--good)") : "var(--text-mute)") }}>
                {lv.sub_state === "flat" ? "WAITING RE-BUY" : lv.filled ? "RUNNING" : isNextArmed ? "PROCESSING" : "PENDING"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="w-2 h-2 rounded-full" style={{ background: dotFinal }} />
            <span className="text-[12px] font-black" style={{ color: isNextArmed ? "#3b82f6" : (lv.filled ? "var(--good)" : "var(--text-mute)") }} data-testid={`sbm-live-${lv.level}`}>
              {lv.filled ? "Live" : isNextArmed ? "Processing" : "Pending"}
            </span>
            {lv.filled
              ? <CheckCircle2 size={15} style={{ color: "var(--good)" }} />
              : isNextArmed
                ? <RefreshCw size={15} className="animate-spin" style={{ color: "#3b82f6" }} />
                : <Clock size={15} style={{ color: "var(--text-mute)" }} />}
          </div>
        </div>

        {/* READY-TO-BUY note — only on the armed next call's card */}
        {isNextArmed && (
          lv.balance_blocked ? (
            <div className="mt-2 flex items-start gap-1.5 rounded-lg px-2.5 py-2 text-[10.5px] leading-snug"
              style={{ background: "rgba(245,158,11,0.12)", border: "1px solid rgba(245,158,11,0.4)" }}
              data-testid={`sbm-buy-blocked-${lv.level}`}>
              <TrendingDown size={13} className="shrink-0 mt-0.5" style={{ color: "#b45309" }} />
              <div className="min-w-0 flex-1">
                <div className="font-black" style={{ color: "#b45309" }}>Ready to buy — but balance short</div>
                <div style={{ color: "var(--text-mute)" }}>
                  Drop target hit ✓ · This call needs <span className="font-black tabular-nums">${fmtNum(lv.amount_usdt, 2)}</span>. The bot never buys a smaller/dust amount — add funds and it buys on the next <span className="font-black" style={{ color: "var(--good)" }}>{fmtNum(_buyCb, 2)}% green bounce</span>.
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-2 flex items-start gap-1.5 rounded-lg px-2.5 py-2 text-[10.5px] leading-snug"
              style={{ background: "rgba(59,130,246,0.10)", border: "1px solid rgba(59,130,246,0.35)" }}
              data-testid={`sbm-buy-armed-${lv.level}`}>
              <TrendingDown size={13} className="shrink-0 mt-0.5" style={{ color: "#3b82f6" }} />
              <div className="min-w-0 flex-1">
                <div className="font-black" style={{ color: "#3b82f6" }}>Ready to buy — drop target hit ✓</div>
                <div style={{ color: "var(--text-mute)" }}>
                  Waiting for a <span className="font-black" style={{ color: "var(--good)" }}>{fmtNum(_buyCb, 2)}% green bounce</span> — won't buy while price keeps falling. Buys ≈ <span className="font-black tabular-nums" style={{ color: "#3b82f6" }}>{fmtPrice(_buyTrig)}</span>
                </div>
              </div>
            </div>
          )
        )}

        {/* CYCLE / ONE SHOT / SELL NOW — mirrors the main trade card */}
        {(() => {
          const canSell = beam && lv.filled && lv.qty > 0 && lv.sub_state !== "flat";
          return (
            <div className="grid grid-cols-3 gap-1.5 mt-2.5">
              <button
                onClick={() => switchMode("cycle")}
                disabled={busy}
                className="rounded-lg py-1.5 px-1 flex items-center justify-center gap-1 select-none"
                style={botMode === "cycle" ? { background: GRAD, color: "#fff" } : { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--ink)" }}
                data-testid={`sbm-cycle-btn-${lv.level}`}
              >
                <RefreshCw size={12} className="shrink-0" />
                <span className="text-[10px] font-black tracking-wide">CYCLE</span>
              </button>
              <button
                onClick={() => switchMode("oneshot")}
                disabled={busy}
                className="rounded-lg py-1.5 px-1 flex items-center justify-center gap-1 select-none"
                style={botMode === "oneshot" ? { background: GRAD, color: "#fff" } : { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--ink)" }}
                data-testid={`sbm-oneshot-btn-${lv.level}`}
              >
                <span className="w-[13px] h-[13px] rounded-full flex items-center justify-center text-[8.5px] font-black shrink-0" style={botMode === "oneshot" ? { border: "1.5px solid #fff" } : { border: "1.5px solid var(--ink)" }}>1</span>
                <span className="text-[10px] font-black tracking-wide">ONE SHOT</span>
              </button>
              <button
                onClick={() => canSell && sellSub(lv.real_call)}
                disabled={busy || !canSell}
                className="rounded-lg py-1.5 px-1 flex items-center justify-center gap-1 select-none"
                style={{ background: "var(--surface)", border: "1px solid var(--ink)", color: "var(--ink)", opacity: canSell ? 1 : 0.45 }}
                data-testid={`sbm-sellnow-btn-${lv.level}`}
              >
                <Send size={11} className="shrink-0" />
                <span className="text-[10px] font-black tracking-wide">SELL NOW</span>
              </button>
            </div>
          );
        })()}

        {/* stats row — Initial Safety Orders show ONE combined Average + Sell price
            (they average together); Sub-Beam cards keep their own Live P&L + TP. */}
        <div className="flex items-end justify-between mt-2.5">
          <div>
            <div className="text-[10px] font-semibold" style={{ color: "var(--text-mute)" }}>{beam ? "Avg Entry" : "Order Entry"}</div>
            <div className="text-[15px] font-black tabular-nums leading-tight" style={{ color: "var(--ink)" }} data-testid={`sbm-entry-${lv.level}`}>
              {lv.entry_price > 0 ? fmtPrice(lv.entry_price) : "—"}
            </div>
            <div className="text-[9px] font-semibold tabular-nums" style={{ color: "var(--text-mute)" }} data-testid={`sbm-size-${lv.level}`}>
              {lv.qty > 0 ? `${fmtNum(lv.qty, lv.qty >= 1 ? 3 : 6)} ${sym}` : "—"} · ${fmtNum(lv.amount_usdt, 2)}
            </div>
            {!beam && hasPnl && (
              <div className="text-[11px] font-black tabular-nums mt-1 flex items-center gap-1" style={{ color: up ? "var(--good)" : "var(--bad)" }} data-testid={`sbm-init-pnl-${lv.level}`}>
                <span className="text-[8px] font-bold uppercase tracking-wide" style={{ color: "var(--text-mute)" }}>P&amp;L</span>
                {up ? "+" : "-"}${fmtNum(Math.abs(pnl), 2)} ({up ? "+" : ""}{fmtNum(pnlPct, 2)}%)
              </div>
            )}
          </div>
          {beam ? (
            <>
              <div className="text-center">
                <div className="text-[10px] font-semibold" style={{ color: "var(--text-mute)" }}>Live P&amp;L</div>
                <div className="text-[15px] font-black tabular-nums leading-tight" style={{ color: hasPnl ? (up ? "var(--good)" : "var(--bad)") : "var(--text-mute)" }} data-testid={`sbm-pnl-${lv.level}`}>
                  {hasPnl ? `${up ? "+" : "-"}$${fmtNum(Math.abs(pnl), 2)}` : "—"}
                </div>
                {hasPnl && (
                  <div className="text-[9px] font-bold" style={{ color: up ? "var(--good)" : "var(--bad)" }}>
                    ({up ? "+" : ""}{fmtNum(pnlPct, 2)}%)
                  </div>
                )}
              </div>
              <div className="text-right">
                <div className="text-[10px] font-semibold" style={{ color: accent }}>TP Target</div>
                <div className="text-[15px] font-black tabular-nums leading-tight" style={{ color: accent }} data-testid={`sbm-tp-${lv.level}`}>
                  {lv.tp_price > 0 ? fmtPrice(lv.tp_price) : "—"}
                </div>
                <div className="text-[9px] font-semibold tabular-nums" style={{ color: "var(--text-mute)" }}>+{fmtNum(lv.tp_pct, 2)}%</div>
              </div>
            </>
          ) : (
            <>
              <div className="text-center">
                <div className="text-[10px] font-semibold" style={{ color: "var(--text-mute)" }}>Average (All)</div>
                <div className="text-[15px] font-black tabular-nums leading-tight" style={{ color: "var(--ink)" }} data-testid={`sbm-initavg-${lv.level}`}>
                  {(baseAvg > 0 ? baseAvg : initAvg) > 0 ? fmtPrice(baseAvg > 0 ? baseAvg : initAvg) : "—"}
                </div>
                <div className="text-[9px] font-semibold tabular-nums" style={{ color: "var(--text-mute)" }}>{initFilled.length} orders</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-semibold" style={{ color: accent }}>Sells @</div>
                <div className="text-[15px] font-black tabular-nums leading-tight" style={{ color: accent }} data-testid={`sbm-initsell-${lv.level}`}>
                  {initSell > 0 ? fmtPrice(initSell) : "—"}
                </div>
                <div className="text-[9px] font-semibold tabular-nums" style={{ color: "var(--text-mute)" }}>+{fmtNum(wtp, 2)}%</div>
              </div>
            </>
          )}
        </div>
        {/* AVERAGE · SBM · TP — bottom row, same size/look as the main trade card */}
        <div className="grid grid-cols-3 gap-1.5 mt-2.5">
          <div
            className="rounded-lg py-1.5 px-1 flex items-center justify-center gap-1 select-none"
            style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--ink)", opacity: lv.filled ? 1 : 0.45 }}
            data-testid={`sbm-average-btn-${lv.level}`}
          >
            <TrendingUp size={12} className="shrink-0" />
            <span className="text-[10px] font-black tracking-wide">AVERAGE</span>
          </div>
          <div
            className="rounded-lg py-1.5 px-1 flex items-center justify-center gap-1 select-none"
            style={beam ? { background: GRAD, color: "#fff" } : { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--ink)" }}
            data-testid={`sbm-sbm-btn-${lv.level}`}
          >
            <Layers size={12} className="shrink-0" />
            <span className="text-[10px] font-black tracking-wide">SBM</span>
          </div>
          <div
            className="rounded-lg py-1.5 px-1 flex items-center justify-center gap-1 select-none"
            style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--good)" }}
            data-testid={`sbm-tp-btn-${lv.level}`}
          >
            <Database size={12} className="shrink-0" />
            <span className="text-[10px] font-black tracking-wide">TP +{fmtNum(lv.tp_pct, 2)}%</span>
          </div>
        </div>

        {lv.trailing && lv.trail_sell_price > 0 && (
          <div className="mt-2 rounded-lg px-2.5 py-2 flex items-start gap-1.5 leading-snug" style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.35)" }} data-testid={`sbm-trailing-${lv.level}`}>
            <TrendingUp size={13} className="shrink-0 mt-0.5" style={{ color: "var(--good)" }} />
            <div className="min-w-0">
              <div className="text-[10px] font-black" style={{ color: "var(--good)" }}>
                Smart trigger ON — target hit ✓ · about to sell
              </div>
              <div className="text-[9.5px] font-semibold" style={{ color: "var(--text-mute)" }}>
                Riding peak <span className="font-black" style={{ color: "var(--ink)" }}>{fmtPrice(lv.peak)}</span> ↑ — sells on a <span className="font-black" style={{ color: "var(--bad)" }}>{fmtNum(data?.whole_take_profit_callback || 0, 2)}% red pullback</span>, ≈ <span className="font-black tabular-nums" style={{ color: "var(--good)" }}>{fmtPrice(lv.trail_sell_price)}</span>
              </div>
            </div>
          </div>
        )}
        {lv.block_reason && (
          <div className="mt-2 rounded-lg px-2 py-1.5 flex items-center gap-1.5 text-[9.5px] font-bold leading-snug" style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.35)" }} data-testid={`sbm-block-${lv.level}`}>
            <AlertTriangle size={12} className="shrink-0" style={{ color: "var(--bad)" }} />
            <span style={{ color: "var(--bad)" }}>
              Sell blocked — {lv.block_reason}
            </span>
          </div>
        )}
        {lv.filled && lv.below_min_order && !lv.block_reason && (
          <div className="mt-2 rounded-lg px-2.5 py-2 flex items-start gap-1.5 leading-snug" style={{ background: "rgba(245,158,11,0.12)", border: "1px solid rgba(245,158,11,0.4)" }} data-testid={`sbm-below-min-${lv.level}`}>
            <AlertTriangle size={13} className="shrink-0 mt-0.5" style={{ color: "#f59e0b" }} />
            <div className="min-w-0">
              <div className="text-[10px] font-black" style={{ color: "#f59e0b" }}>
                {lv.tp_hit ? "Target hit — but too small to sell" : "Too small to sell on exchange"}
              </div>
              <div className="text-[9.5px] font-semibold" style={{ color: "var(--text-mute)" }}>
                This lot is only <span className="font-black" style={{ color: "var(--ink)" }}>${fmtNum(lv.value_usdt, 2)}</span> — below the exchange minimum of <span className="font-black" style={{ color: "var(--ink)" }}>${fmtNum(lv.min_order_usdc || 10, 0)}</span>. The exchange rejects the sell (not an app error). It will sell automatically once its value rises above ${fmtNum(lv.min_order_usdc || 10, 0)}.
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center" style={{ background: "rgba(0,0,0,0.5)", touchAction: "manipulation" }} onClick={onClose} data-testid="sbm-modal">
      <div className="w-full max-w-md rounded-2xl px-4 pt-5 pb-4 max-h-[88vh] overflow-y-auto" style={{ background: "var(--surface)", boxShadow: "0 10px 40px rgba(0,0,0,0.3)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: "rgba(37,99,235,0.12)" }}>
            <Layers size={19} style={{ color: "#2563EB" }} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-display font-black text-lg leading-tight" style={{ color: "var(--ink)" }}>Sub-Beam Mode</div>
            <div className="text-[11px] font-bold" style={{ color: "var(--text-mute)" }}>{sym}/USDT · averaging sub-positions</div>
          </div>
          <button
            onClick={async () => {
              if (busy) return;
              setBusy(true);
              try {
                const { data: r } = await api.post(`/bots/${symbol}/retick`);
                if (r?.ran) toast.success("Bot re-checked — caught up on any missed buy/sell");
                else toast.message(r?.reason || "Bot is not running");
              } catch (e) {
                toast.error(e?.response?.data?.detail || "Could not re-check the bot");
              }
              load(true);
              setTimeout(() => setBusy(false), 600);
            }}
            data-testid="sbm-retick"
            title="Re-check now — if a buy/sell was missed, the bot catches up instantly"
            className="shrink-0 p-1.5 rounded-lg"
            style={{ background: "rgba(37,99,235,0.10)" }}
          >
            <RefreshCw size={17} className={busy ? "animate-spin" : ""} style={{ color: "#2563EB" }} />
          </button>
          <button onClick={onClose} data-testid="sbm-close" className="shrink-0 p-1"><X size={20} style={{ color: "var(--text-mute)" }} /></button>
        </div>

        {loading || !data ? (
          <div className="py-10 text-center text-sm" style={{ color: "var(--text-mute)" }}>Loading…</div>
        ) : (
          <>
            {/* Active sub-position count — only counts real Sub-Beam positions (5th order+) */}
            <div className="mt-4 rounded-xl px-3.5 py-3 flex items-center justify-between" style={{ background: "linear-gradient(90deg, rgba(124,58,237,0.10), rgba(16,185,129,0.10))", border: "1px solid var(--border)" }}>
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-wide" style={{ color: "var(--text-mute)" }}>Active Sub-Positions</div>
                <div className="text-[22px] font-black tabular-nums leading-tight" style={{ color: beamActive ? VIOLET : "var(--text-mute)" }} data-testid="sbm-active-count">
                  {beamFilled} <span className="text-[13px]" style={{ color: "var(--text-mute)" }}>/ {beamTotal}</span>
                </div>
              </div>
              <div className="text-center">
                <div className="text-[10.5px] font-bold uppercase tracking-wide" style={{ color: "var(--text-mute)" }}>Live Price</div>
                <div className="text-[16px] font-black tabular-nums leading-tight mt-0.5" style={{ color: "#16A34A" }} data-testid="sbm-live-price">
                  {curPx > 0 ? fmtPrice(curPx) : "—"}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10.5px] font-bold uppercase tracking-wide" style={{ color: "var(--text-mute)" }}>Status</div>
                <div className="text-[13px] font-black" style={{ color: beamActive ? VIOLET : "var(--text-mute)" }}>
                  {beamActive ? "ACTIVE" : mcCount > 0 ? "AVERAGING" : hasPos ? "BASE ONLY" : "IDLE"}
                </div>
              </div>
            </div>

            {/* ===== BASE CALLS P&L (Entry..C{start-1}) — REAL, independent =====
                Sirf base calls (Entry..C3) ka asli floating P&L, unke apne reconstructed
                fills se. Sub-beans (C4+) ka koi asar isme NAHI aata. Base ka take-profit
                sirf inke saamoohik average se +{wtp}% upar jaane par hi trigger hota hai. */}
            {hasPos && baseQty > 1e-9 && (
              <div className="mt-3 rounded-xl px-4 py-3 flex items-center justify-between"
                style={{ background: basePortion < 0 ? "rgba(239,68,68,0.12)" : "rgba(16,185,129,0.12)",
                         border: `1.5px solid ${basePortion < 0 ? "rgba(239,68,68,0.5)" : "rgba(16,185,129,0.5)"}` }}
                data-testid="sbm-base-pnl-row">
                <div>
                  <div className="text-[11px] font-black uppercase tracking-wide" style={{ color: "var(--text-mute)" }}>Base Calls P&amp;L</div>
                  <div className="text-[10px] font-semibold" style={{ color: "var(--text-mute)" }}>Entry..C{subStart - 1} · shared avg, TP +{fmtNum(wtp, 2)}%</div>
                </div>
                <div className="text-[22px] font-black tabular-nums text-right" style={{ color: basePortion < 0 ? "var(--bad)" : "var(--good)" }} data-testid="sbm-total-pnl">
                  {basePortion < 0 ? "-" : "+"}${fmtNum(Math.abs(basePortion), 2)}
                  {baseCost > 0 && <span className="text-[12px] font-bold"> ({(basePortion / baseCost) * 100 >= 0 ? "+" : ""}{fmtNum((basePortion / baseCost) * 100, 2)}%)</span>}
                </div>
              </div>
            )}
            {/* ===== SUB-BEANS P&L (C{start}+) — REAL, fully independent =====
                Har sub apne OWN entry par — base par koi asar nahi. */}
            {_subFilled.length > 0 && (
              <div className="mt-2 rounded-xl px-4 py-3 flex items-center justify-between"
                style={{ background: subPnlTotal < 0 ? "rgba(239,68,68,0.10)" : "rgba(16,185,129,0.10)",
                         border: `1px solid ${subPnlTotal < 0 ? "rgba(239,68,68,0.4)" : "rgba(16,185,129,0.4)"}` }}
                data-testid="sbm-subbins-pnl-row">
                <div>
                  <div className="text-[11px] font-black uppercase tracking-wide" style={{ color: "var(--text-mute)" }}>Sub-Beans P&amp;L</div>
                  <div className="text-[10px] font-semibold" style={{ color: "var(--text-mute)" }}>{_subFilled.length} independent · own entry &amp; TP</div>
                </div>
                <div className="text-[18px] font-black tabular-nums text-right" style={{ color: subPnlTotal < 0 ? "var(--bad)" : "var(--good)" }} data-testid="sbm-subbins-pnl">
                  {subPnlTotal < 0 ? "-" : "+"}${fmtNum(Math.abs(subPnlTotal), 2)}
                  {_subCost > 0 && <span className="text-[11px] font-bold"> ({(subPnlTotal / _subCost) * 100 >= 0 ? "+" : ""}{fmtNum((subPnlTotal / _subCost) * 100, 2)}%)</span>}
                </div>
              </div>
            )}

            {/* Initial safety orders (calls 1..start-1) — blend into averaged entry */}
            {initialLevels.length > 0 && (
              <div className="mt-4">
                <div className="flex items-center gap-1.5 mb-2">
                  <Target size={14} style={{ color: "#2563EB" }} />
                  <span className="text-[12px] font-black uppercase tracking-wide" style={{ color: "var(--ink)" }}>Initial Safety Orders</span>
                </div>
                <div className="space-y-2" data-testid="sbm-initial-levels">
                  {initialLevels.map((lv) => <LevelCard key={lv.level} lv={lv} beam={false} />)}
                </div>
              </div>
            )}

            {/* Sub-Beam Mode (calls start..limit) — each managed separately with own TP */}
            {beamLevels.length > 0 && (
              <div className="mt-4">
                <div className="flex items-center gap-1.5 mb-2">
                  <Layers size={14} style={{ color: VIOLET }} />
                  <span className="text-[12px] font-black uppercase tracking-wide" style={{ color: VIOLET }}>Sub-Beam Mode</span>
                  <span className="text-[8.5px] font-bold px-1.5 py-0.5 rounded-md" style={{ background: "rgba(124,58,237,0.12)", color: VIOLET }}>managed separately</span>
                </div>
                <div className="space-y-2" data-testid="sbm-levels">
                  {beamLevels.map((lv) => <LevelCard key={lv.level} lv={lv} beam={true} />)}
                </div>
              </div>
            )}

            <div className="text-[10px] mt-3 leading-relaxed" style={{ color: "var(--text-mute)" }}>
              Safety orders 1–{subStart - 1} blend into the averaged entry above (one shared take-profit). From order {subStart}, each Sub-Beam position is managed separately with its own entry, size and take-profit target.
            </div>

            <button onClick={onClose} className="w-full mt-4 py-2.5 rounded-xl text-[13px] font-black text-white select-none" style={{ background: GRAD, touchAction: "manipulation" }} data-testid="sbm-done">
              Done
            </button>
          </>
        )}
      </div>
    </div>
  );
}


function BotRow({ bot, onDone }) {
  const navigate = useNavigate();
  const ticker = useBinanceStream(bot.symbol);
  const [modal, setModal] = useState(null); // 'sell' | 'oneshot' | 'cycle'
  const [avgOpen, setAvgOpen] = useState(false);
  const [sbmOpen, setSbmOpen] = useState(false);
  const isRunning = String(bot.status || "").toLowerCase() === "running";
  const live = (ticker?.price || 0) > 0 ? ticker.price : bot.avg_price || 0;
  const qty = bot.position_qty || 0;
  const avg = bot.avg_price || 0;
  const hasPos = qty > 0 && avg > 0;
  // MAIN CARD P&L = TOTAL PORTFOLIO P&L (base calls + ALL sub-bins combined).
  // Prefer the TRUE held cost basis (sum of the real executed fills, from backend) so
  // this equals exactly the sum of the per-call cards in the SBM modal and does NOT
  // drift with the engine's blended avg_price. Falls back to qty×(live−avg) when the
  // true cost isn't available or doesn't reconcile with the held qty.
  // MAIN CARD P&L = BASE CALLS ONLY (Entry..C{start-1}) at their shared average.
  // Sub-beans (C4+) are INDEPENDENT — their floating P&L is NOT shown here. The backend
  // sends base_avg + base_qty (real reconstructed Entry..C3 fills) so this number matches
  // the SBM modal's "Base Calls P&L" EXACTLY. Falls back to a local derivation only if the
  // backend didn't provide it.
  const bBaseAvg = Number(bot.base_avg || 0);
  const bBaseQty = Number(bot.base_qty || 0);
  let floating, floatPct;
  if (hasPos && bBaseAvg > 0 && bBaseQty > 0) {
    floating = bBaseQty * (live - bBaseAvg);
    floatPct = (live / bBaseAvg - 1) * 100;
  } else {
    const trueQty = bot.true_held_qty || 0;
    const trueCost = bot.true_held_cost || 0;
    const useTrue = hasPos && trueQty > 0 && Math.abs(trueQty - qty) / qty < 0.03;
    const _heldSubsPnl = (bot.sub_positions || []).filter((sp) => sp.state === "holding" && (sp.qty || 0) > 0);
    const _subHoldQty = _heldSubsPnl.reduce((s, sp) => s + Number(sp.qty || 0), 0);
    const _subHoldCost = _heldSubsPnl.reduce((s, sp) => s + Number(sp.qty || 0) * Number(sp.entry0 || sp.buy_price || 0), 0);
    const baseQtyCard = Math.max(0, qty - _subHoldQty);
    const _totalCost = useTrue ? trueCost : qty * avg;
    const baseCostCard = Math.max(0, _totalCost - _subHoldCost);
    floating = (!hasPos || baseQtyCard <= 1e-9) ? 0 : (baseQtyCard * live - baseCostCard);
    floatPct = (!hasPos || baseCostCard <= 0) ? 0 : (floating / baseCostCard) * 100;
  }
  const negative = floating < 0;
  const round = bot.cycles_completed || 0; // eslint-disable-line no-unused-vars
  const mode = bot.trade_mode || "cycle";
  const sym = bot.symbol.replace(/USDT$/, "");

  // Sub-Beam Mode (SBM): only truly ACTIVE once the 5th safety order fills.
  // Calls 1-4 just build the average, so SBM must NOT show active for them.
  const sbmCount = bot.margin_call_count || 0;
  const sbmLimit = bot.margin_call_limit || 0;
  // Active sub-bins = sub-positions CURRENTLY holding a position (raw sub_positions
  // is present in the /bots list response; sub_positions_detail is not).
  // Buy -> +1, target-hit sell (goes flat) -> -1.
  const sbmBeamCount = (bot.sub_positions || []).filter((sp) => sp.state === "holding" && (sp.qty || 0) > 0).length;
  const sbmActive = hasPos && sbmBeamCount > 0;

  // One Shot sirf BASE (average) calls tak allowed. SBM start hote hi (koi sub-bin bana
  // ho, ya calls sub_position_start tak pahunch gaye) One Shot LOCK — backend guard ke
  // bilkul same condition. (Agar bot already One Shot hai to lock nahi dikhate.)
  const oneShotLocked =
    mode !== "oneshot" &&
    ((bot.sub_positions || []).length > 0 ||
      (bot.margin_call_count || 0) >= (bot.sub_position_start || 5));

  // Prefetch SBM detail into cache on mount so the modal opens instantly.
  useEffect(() => {
    if (!hasPos || sbmCache[bot.symbol]) return;
    api.get(`/bots/${bot.symbol}`).then(({ data }) => { sbmCache[bot.symbol] = data; }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bot.symbol, hasPos]);

  // Take Profit badge: % at which auto-sell fires.
  // Base = TP ratio; once armed (price crossed TP), trailing % follows the
  // peak — it can also sit BELOW the base (e.g. +1.3% after a 1.6% spike).
  const tpRatio = bot.whole_take_profit_ratio || 1.5;
  const tpCb = bot.whole_take_profit_callback || 0.3;
  // Use the REAL base average (Entry..C3 fills) — NOT the blended avg_price which
  // drifts after many sub trades and would falsely "arm" the base at a loss.
  const _baseAvgForTp = bBaseAvg > 0 ? bBaseAvg : avg;
  const tpHitLive = hasPos && live >= _baseAvgForTp * (1 + tpRatio / 100);
  const effPeak = Math.max(bot.peak_price || 0, tpHitLive ? live : 0);
  let wftPct = tpRatio;
  if (hasPos && effPeak > 0) {
    wftPct = ((effPeak * (1 - tpCb / 100) - avg) / avg) * 100;
  }

  const act = async () => {
    const action = modal;
    setModal(null);
    const tid = toast.loading(action === "sell" ? `Selling ${sym} position...` : `Switching ${sym} mode...`);
    try {
      if (action === "sell") {
        const { data } = await api.post(`/bots/${bot.symbol}/sell-now`);
        const p = data.profit || 0;
        toast.success(`${sym} sold at $${fmtNum(data.price, 4)} · P&L ${p >= 0 ? "+" : ""}$${fmtNum(p, 2)}`, { id: tid });
      } else {
        await api.post(`/bots/${bot.symbol}/mode`, { mode: action });
        toast.success(
          action === "oneshot"
            ? `${sym}: One Shot mode ON — bot will stop after next profit is booked`
            : `${sym}: Cycle mode ON — auto re-buy enabled`,
          { id: tid }
        );
      }
      onDone && onDone();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Action failed", { id: tid });
    }
  };

  const modalCfg = {
    sell: {
      title: `Sell ${sym} Position?`,
      desc: `Your current position (${fmtNum(qty, 4)} ${sym}) will be SOLD instantly at market price and the P&L will be booked. Are you sure?`,
      confirmLabel: "Yes, Sell Now",
      danger: true,
    },
    oneshot: {
      title: "One Shot Mode?",
      desc: `The ${sym} bot will STOP right after the next profit is booked — it will not re-buy. The current position will still sell normally at Take Profit.`,
      confirmLabel: "Yes, One Shot",
    },
    cycle: {
      title: "Cycle Mode?",
      desc: `The ${sym} bot will automatically RE-BUY after every profit is booked and keep running rounds continuously.`,
      confirmLabel: "Yes, Cycle On",
    },
  };

  return (
    <div
      onClick={() => navigate(`/trade-settings/${bot.symbol}`)}
      className="w-full text-left rounded-xl px-3 py-2.5 cursor-pointer"
      style={{ ...CARD, ...(isRunning ? { border: "1.5px solid #2563EB" } : {}), touchAction: "manipulation" }}
      data-testid={`bot-card-${bot.symbol}`}
    >
      <div className="flex items-center gap-2.5">
        <CoinIcon symbol={sym} size={34} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[14px] font-black leading-tight" style={{ color: "var(--ink)" }}>
            {sym}/USDT
            {sbmActive && (
              <span
                className="flex items-center gap-0.5 text-[8.5px] font-black px-1.5 py-0.5 rounded-md text-white"
                style={{ background: "linear-gradient(90deg, #2563EB, #10B981)" }}
                data-testid={`bot-sbm-badge-${bot.symbol}`}
              >
                <Layers size={9} /> SBM {sbmBeamCount}
              </span>
            )}
          </div>
          <div className="text-[10px] font-bold uppercase tracking-wide mt-0.5" style={{ color: "var(--text-mute)" }}>
            {mode === "oneshot" ? "ONE SHOT" : "CYCLE"} ·{" "}
            <span style={{ color: isRunning ? "var(--good)" : "var(--text-mute)" }}>
              {isRunning ? "RUNNING" : "IDLE"}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="w-2 h-2 rounded-full" style={{ background: isRunning ? "var(--good)" : "#9CA3AF" }} />
          <span className="text-[12.5px] font-black" style={{ color: isRunning ? "var(--good)" : "var(--text-mute)" }}>
            {isRunning ? "Live" : "Idle"}
          </span>
          <MoreVertical size={16} style={{ color: "var(--ink)" }} />
        </div>
      </div>

      {/* CYCLE / ONE SHOT / SELL NOW */}
      <div className="grid grid-cols-3 gap-1.5 mt-2.5" style={{ touchAction: "manipulation" }} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
        <button
          onClick={() => mode !== "cycle" && setModal("cycle")}
          className="rounded-lg py-1.5 px-1 flex items-center justify-center gap-1 select-none"
          style={mode === "cycle"
            ? { background: GRAD, color: "#fff", touchAction: "manipulation" }
            : { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--ink)", touchAction: "manipulation" }}
          data-testid={`bot-cycle-btn-${bot.symbol}`}
        >
          <RefreshCw size={12} className="shrink-0" />
          <span className="text-[10px] font-black tracking-wide">CYCLE</span>
        </button>
        <button
          onClick={() => {
            if (oneShotLocked) {
              toast.error("Sub-Bin Mode is active — One Shot works on base (average) calls only.");
              return;
            }
            mode !== "oneshot" && setModal("oneshot");
          }}
          className="rounded-lg py-1.5 px-1 flex items-center justify-center gap-1 select-none"
          style={mode === "oneshot"
            ? { background: GRAD, color: "#fff", touchAction: "manipulation" }
            : oneShotLocked
            ? { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text-mute)", opacity: 0.45, cursor: "not-allowed", touchAction: "manipulation" }
            : { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--ink)", touchAction: "manipulation" }}
          data-testid={`bot-oneshot-btn-${bot.symbol}`}
        >
          {oneShotLocked
            ? <Lock size={11} className="shrink-0" />
            : <span className="w-[13px] h-[13px] rounded-full flex items-center justify-center text-[8.5px] font-black shrink-0"
                style={mode === "oneshot" ? { border: "1.5px solid #fff" } : { border: "1.5px solid var(--ink)" }}>1</span>}
          <span className="text-[10px] font-black tracking-wide">ONE SHOT</span>
        </button>
        <button
          onClick={() => hasPos && setModal("sell")}
          className="rounded-lg py-1.5 px-1 flex items-center justify-center gap-1 select-none"
          style={{ background: "var(--surface)", border: "1px solid var(--ink)", color: "var(--ink)", opacity: hasPos ? 1 : 0.45, touchAction: "manipulation" }}
          data-testid={`bot-sellnow-btn-${bot.symbol}`}
        >
          <Send size={11} className="shrink-0" />
          <span className="text-[10px] font-black tracking-wide">SELL NOW</span>
        </button>
      </div>
      {oneShotLocked && (
        <div className="flex items-center gap-1 mt-1.5 text-[10px] font-semibold" style={{ color: "var(--text-mute)" }} data-testid={`bot-oneshot-locked-note-${bot.symbol}`}>
          <Lock size={10} className="shrink-0" />
          <span>Sub-Bin Mode active — One Shot works on base calls only. Locked for now.</span>
        </div>
      )}

      <div className="flex items-end justify-between mt-2.5">
        <div>
          <div className="text-[10px] font-semibold" style={{ color: "var(--text-mute)" }}>Live Price</div>
          <div className="text-[15px] font-black tabular-nums leading-tight" style={{ color: "var(--ink)" }}>
            {fmtPrice(live)}
          </div>
        </div>
        <div className="text-center">
          <div className="text-[10px] font-semibold" style={{ color: "var(--text-mute)" }}>Base P&L</div>
          <div className="text-[15px] font-black tabular-nums leading-tight" style={{ color: hasPos ? (negative ? "var(--bad)" : "var(--good)") : "var(--text-mute)" }} data-testid={`bot-total-pnl-${bot.symbol}`}>
            {hasPos ? `$${negative ? "-" : "+"}${fmtNum(Math.abs(floating), 2)}` : "—"}
            {hasPos && (
              <span className="text-[10.5px] font-bold"> ({negative ? "" : "+"}{fmtNum(floatPct, 2)}%)</span>
            )}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-semibold" style={{ color: "var(--text-mute)" }}>Position</div>
          <div className="text-[13px] font-black tabular-nums leading-tight" style={{ color: "var(--ink)" }}>
            <span style={{ color: "var(--good)" }}>{bot.buy_count || 0}</span> Buys ·{" "}
            <span style={{ color: "var(--bad)" }}>{bot.sell_count || 0}</span> Sells
          </div>
        </div>
      </div>

      {/* AVERAGE · SBM · TP — top row ke bilkul same size/look/layout */}
      <div className="grid grid-cols-3 gap-1.5 mt-2.5" style={{ touchAction: "manipulation" }} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
        <button
          onClick={() => hasPos && setAvgOpen(true)}
          className="rounded-lg py-1.5 px-1 flex items-center justify-center gap-1 select-none"
          style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--ink)", opacity: hasPos ? 1 : 0.45, touchAction: "manipulation" }}
          data-testid={`bot-average-btn-${bot.symbol}`}
        >
          <TrendingUp size={12} className="shrink-0" />
          <span className="text-[10px] font-black tracking-wide">AVERAGE</span>
        </button>
        <button
          onClick={() => setSbmOpen(true)}
          className="rounded-lg py-1.5 px-1 flex items-center justify-center gap-1 select-none"
          style={sbmActive
            ? { background: GRAD, color: "#fff", touchAction: "manipulation" }
            : { background: "var(--surface)", border: "1px solid var(--border)", color: "var(--ink)", touchAction: "manipulation" }}
          data-testid={`bot-sbm-btn-${bot.symbol}`}
        >
          <Layers size={12} className="shrink-0" />
          <span className="text-[10px] font-black tracking-wide">SBM{sbmActive ? ` ${sbmBeamCount}` : ""}</span>
        </button>
        <div
          className="rounded-lg py-1.5 px-1 flex items-center justify-center gap-1 select-none"
          style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--good)", touchAction: "manipulation" }}
          data-testid={`bot-tp-${bot.symbol}`}
        >
          <Database size={12} className="shrink-0" />
          <span className="text-[10px] font-black tracking-wide">TP +{fmtNum(wftPct, 2)}%</span>
        </div>
      </div>

      {isRunning && !hasPos && !(bot.last_trade_error || bot.stop_reason) && (() => {
        const cb = bot.buy_in_callback || 0.25;
        const rlow = bot.reentry_low || 0;
        const ref = rlow > 0 ? rlow : live;
        const buyTrigger = ref > 0 ? ref * (1 + cb / 100) : 0;
        const reEntry = (bot.last_sell_price || 0) > 0 || (bot.cycles_completed || 0) > 0;
        return (
          <div
            className="mt-2 rounded-lg px-2.5 py-2 flex items-start gap-2 text-[10.5px] font-semibold leading-snug"
            style={{ background: "rgba(37,99,235,0.07)", border: "1px solid rgba(37,99,235,0.28)", color: "var(--ink)" }}
            data-testid={`bot-waiting-entry-${bot.symbol}`}
          >
            <Clock size={14} className="shrink-0 mt-0.5" style={{ color: "#2563EB" }} />
            <div>
              <div className="font-black" style={{ color: "#2563EB" }}>
                Smart entry active — waiting for buy signal
              </div>
              <div style={{ color: "var(--text-mute)" }}>
                {reEntry
                  ? "Cycle sold — the bot will NOT re-buy while the price keeps falling. "
                  : "The bot will NOT buy while the price keeps falling. "}
                It buys only after a <span className="font-black" style={{ color: "var(--good)" }}>+{fmtNum(cb, 2)}% green bounce</span>
                {rlow > 0 ? <> off the low (${fmtPrice(rlow)})</> : null}
                {buyTrigger > 0 ? <> — around <span className="font-black" style={{ color: "var(--ink)" }}>${fmtPrice(buyTrigger)}</span></> : null}.
              </div>
            </div>
          </div>
        );
      })()}

      {isRunning && hasPos && (() => {
        // Which specific calls have hit their take-profit and are now armed
        // (riding the peak, about to sell on a red pullback). Base + each sub-bin
        // that has a live peak. Names match the SBM modal (Base, C4, C5 …).
        const sbmStart = bot.sub_position_start || 5;
        const heldSubs = (bot.sub_positions || [])
          .filter((s) => String(s.state || "") === "holding" && Number(s.qty || 0) > 0)
          .sort((a, b) => Number(b.entry0 || b.buy_price || 0) - Number(a.entry0 || a.buy_price || 0));
        const armed = [];
        // Only flag a call as "about to sell" when the LIVE price is still inside its
        // profit zone (>= entry+(tp-callback)%). A stored peak alone is NOT enough — if
        // price spiked (arming the peak) then fell back below the floor, the call is
        // HOLDING to protect profit, not about to sell. This kills the stale/false
        // "Smart profit lock" banner that showed while P&L sat near 0%.
        const baseFloor = _baseAvgForTp > 0 ? _baseAvgForTp * (1 + Math.max(tpRatio - tpCb, 0) / 100) : 0;
        if (effPeak > 0 && (baseFloor <= 0 || live >= baseFloor)) armed.push({ label: "Base", peak: effPeak, sell: effPeak * (1 - tpCb / 100) });
        heldSubs.forEach((s, idx) => {
          const pk = Number(s.peak || 0);
          const sEntry = Number(s.entry0 || s.buy_price || 0);
          const sTp = Number(s.tp_pct || tpRatio);
          const sFloor = sEntry > 0 ? sEntry * (1 + Math.max(sTp - tpCb, 0) / 100) : 0;
          if (pk > 0 && (sFloor <= 0 || live >= sFloor)) armed.push({ label: `C${sbmStart + idx}`, peak: pk, sell: pk * (1 - tpCb / 100) });
        });
        if (armed.length === 0) return null;
        const names = armed.map((a) => a.label);
        const nameStr = names.length === 1
          ? names[0]
          : names.slice(0, -1).join(", ") + " & " + names[names.length - 1];
        return (
          <div
            className="mt-2 rounded-lg px-2.5 py-2 flex items-start gap-2 text-[10.5px] font-semibold leading-snug"
            style={{ background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.3)", color: "var(--ink)" }}
            data-testid={`bot-tp-trailing-${bot.symbol}`}
          >
            <TrendingUp size={14} className="shrink-0 mt-0.5" style={{ color: "var(--good)" }} />
            <div className="min-w-0 flex-1">
              <div className="font-black" style={{ color: "var(--good)" }}>
                Smart profit lock active — {nameStr} riding the peak ↑
              </div>
              <div style={{ color: "var(--text-mute)" }}>
                {armed.length === 1 ? "This call hit" : "These calls hit"} the take-profit target. {armed.length === 1 ? "It sells" : "Each sells"} only on a <span className="font-black" style={{ color: "var(--bad)" }}>{fmtNum(tpCb, 2)}% red pullback</span>:
              </div>
              <div className="mt-1 space-y-0.5">
                {armed.map((a) => (
                  <div
                    key={a.label}
                    className="flex items-center justify-between gap-2"
                    data-testid={`bot-armed-${bot.symbol}-${a.label}`}
                  >
                    <span className="font-black" style={{ color: "var(--ink)" }}>{a.label}</span>
                    <span style={{ color: "var(--text-mute)" }}>
                      peak <span className="font-black" style={{ color: "var(--ink)" }}>{fmtPrice(a.peak)}</span> → sells ≈ <span className="font-black tabular-nums" style={{ color: "var(--good)" }}>{fmtPrice(a.sell)}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}


      {(bot.last_trade_error || bot.stop_reason) && (() => {
        const raw = String(bot.last_trade_error || bot.stop_reason || "");
        const low = raw.toLowerCase();
        const transient = /(^|\D)429(\D|$)|rate limit|too many request|busy|retry|timed out|timeout/.test(low);
        // Strip any dumped {headers...} blob + cap length. Defensive: also cleans
        // legacy raw errors already stored in the DB before the backend clean-up.
        let msg = raw.split("{")[0].replace(/[\s,(]+$/, "").trim();
        if (/(^|\D)429(\D|$)|rate limit|too many request/.test(low)) msg = "Exchange busy (rate limit) — retrying automatically";
        if (msg.length > 140) msg = msg.slice(0, 140) + "…";
        return (
          <div
            className="mt-2 rounded-lg px-2.5 py-2 text-[10.5px] font-semibold leading-snug"
            style={transient
              ? { background: "rgba(245,158,11,0.10)", border: "1px solid rgba(245,158,11,0.35)", color: "#b45309" }
              : { background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)", color: "var(--bad)" }}
            data-testid={`bot-error-banner-${bot.symbol}`}
          >
            <span className="font-black">{transient ? "Retrying: " : (hasPos ? "Next order on hold: " : "Last order failed: ")}</span>
            {msg}
          </div>
        );
      })()}

      <div onClick={(e) => e.stopPropagation()}>
        <ConfirmModal
          open={!!modal}
          {...(modalCfg[modal] || {})}
          onConfirm={act}
          onCancel={() => setModal(null)}
        />
        <AverageModal
          open={avgOpen}
          symbol={bot.symbol}
          sym={sym}
          onConfirm={() => { setAvgOpen(false); onDone && onDone(); }}
          onCancel={() => setAvgOpen(false)}
        />
        <SBMModal
          open={sbmOpen}
          symbol={bot.symbol}
          sym={sym}
          livePrice={live}
          onClose={() => setSbmOpen(false)}
        />
      </div>
    </div>
  );
}

/* Idle tab = read-only trade history card (no action, sirf dekhne ke liye) */
function HistoryRow({ bot }) {
  const isRunning = String(bot.status || "").toLowerCase() === "running";
  const profit = bot.cumulative_profit || 0;
  const neg = profit < 0;
  return (
    <div className="w-full rounded-xl px-3 py-2.5" style={CARD} data-testid={`history-card-${bot.symbol}`}>
      <div className="flex items-center gap-2.5">
        <CoinIcon symbol={bot.symbol.replace("USDT", "")} size={34} />
        <div className="flex-1 min-w-0">
          <div className="text-[14px] font-black leading-tight" style={{ color: "var(--ink)" }}>
            {bot.symbol.replace(/USDT$/, "")}/USDT
          </div>
          <div className="text-[10px] font-bold uppercase tracking-wide mt-0.5" style={{ color: "var(--text-mute)" }}>
            TRADE HISTORY
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="w-2 h-2 rounded-full" style={{ background: isRunning ? "var(--good)" : "#9CA3AF" }} />
          <span className="text-[12.5px] font-black" style={{ color: isRunning ? "var(--good)" : "var(--text-mute)" }}>
            {isRunning ? "Live" : "Idle"}
          </span>
        </div>
      </div>

      <div className="flex items-end justify-between mt-2.5">
        <div>
          <div className="text-[10px] font-semibold" style={{ color: "var(--text-mute)" }}>Total Profit</div>
          <div className="text-[15px] font-black tabular-nums leading-tight" style={{ color: neg ? "var(--bad)" : "var(--good)" }}>
            {neg ? "-" : "+"}${fmtNum(Math.abs(profit), 2)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-semibold" style={{ color: "var(--text-mute)" }}>Trades Done</div>
          <div className="text-[15px] font-black tabular-nums leading-tight" style={{ color: "var(--ink)" }}>
            {bot.lifetime_sell_count || 0}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between mt-2.5 pt-2" style={{ borderTop: "1px solid var(--border)" }}>
        <div className="flex items-center gap-1.5 text-[10.5px] font-bold" style={{ color: "var(--text)" }}>
          <CalendarDays size={13} style={{ color: "var(--ink)" }} />
          {fmtD(bot.lifetime_first_at)} <ArrowRight size={11} /> {fmtD(bot.lifetime_last_at)}
        </div>
        <div className="text-[10.5px] font-bold" style={{ color: "var(--text)" }}>
          <span style={{ color: "var(--good)" }}>{bot.lifetime_buy_count || 0}</span> Buys{" "}
          <span style={{ color: "var(--text-mute)" }}>·</span>{" "}
          <span style={{ color: "var(--bad)" }}>{bot.lifetime_sell_count || 0}</span> Sells
        </div>
      </div>
    </div>
  );
}

const EX_META = {
  binance: { id: "binance", name: "Binance", mono: "B", color: "#F3BA2F", quote: "USDT", logo: "https://coin-images.coingecko.com/markets/images/52/small/binance.jpg" },
  kucoin: { id: "kucoin", name: "KuCoin", mono: "K", color: "#24AE8F", quote: "USDT", logo: "https://coin-images.coingecko.com/markets/images/61/small/kucoin.png" },
  lbank: { id: "lbank", name: "LBank", mono: "L", color: "#1E88E5", quote: "USDT", logo: "https://coin-images.coingecko.com/markets/images/118/small/LBank_200_200.png?1757347528" },
  hyperliquid: { id: "hyperliquid", name: "Hyperliquid", mono: "HL", color: "#0B3B36", quote: "USDC", logo: "https://customer-assets-lxgj4vgw.emergentagent.net/job_tgx-api-gateway/artifacts/c48ff1bb886e9d5b_logo.png" },
};

export default function Trades() {
  const [bots, setBots] = useState(null);
  const [bind, setBind] = useState(null);
  const [connected, setConnected] = useState(null); // any exchange bound? null=loading
  const [exUsdt, setExUsdt] = useState(null);
  const [hlBreak, setHlBreak] = useState(null);
  const [exMeta, setExMeta] = useState(() => {
    try {
      const c = JSON.parse(localStorage.getItem("tgx_trade_cache") || "null");
      if (c?.connId && EX_META[c.connId]) return EX_META[c.connId];
    } catch {}
    return { id: "binance", name: "Binance" };
  });
  const reloadBots = () => {
    api.get("/bots").then(({ data }) => setBots(data)).catch(() => {});
  };
  const [filter, setFilter] = useState("live");
  const [prices, setPrices] = useState({});
  const navigate = useNavigate();

  useEffect(() => {
    try {
      const c = JSON.parse(localStorage.getItem("tgx_trade_cache") || "null");
      if (c?.bots) setBots(c.bots);
      if (c?.bind !== undefined) setBind(c.bind);
    } catch {}
    const load = async () => {
      const [b, bBn, bKc, bLb, bHl] = await Promise.all([
        api.get("/bots").then((r) => (Array.isArray(r.data) ? r.data : r.data.bots || [])).catch(() => []),
        api.get("/binance/bind").then((r) => r.data).catch(() => null),
        api.get("/kucoin/bind").then((r) => r.data).catch(() => null),
        api.get("/lbank/bind").then((r) => r.data).catch(() => null),
        api.get("/hyperliquid/bind").then((r) => r.data).catch(() => null),
      ]);
      setBots(b);
      // Connected = any bind record exists (demo included) — matches backend trade gate.
      setConnected(!!(bBn?.mode || bKc?.mode || bLb?.mode || bHl?.mode));
      // Connected exchange: whichever is actually bound (one exchange per account)
      const connId = bLb?.mode ? "lbank" : bKc?.mode ? "kucoin" : bHl?.mode ? "hyperliquid" : bBn?.mode ? "binance" : "binance";
      const bd = connId === "lbank" ? bLb : connId === "kucoin" ? bKc : connId === "hyperliquid" ? bHl : bBn;
      setBind(bd);
      setExMeta(EX_META[connId]);
      try { localStorage.setItem("tgx_trade_cache", JSON.stringify({ bots: b, bind: bd, connId })); } catch {}
      // Exchange card par user ka live balance (jis exchange se bound hai)
      if (bd?.bound) {
        api.get(`/${connId}/account`).then(({ data }) => {
          let bal;
          if (connId === "hyperliquid") {
            // Spot-only: the app trades spot, so show the SPOT USDC balance.
            bal = typeof data.usdc_spot === "number"
              ? data.usdc_spot
              : parseFloat((data.balances || []).find((x) => x.coin === "USDC")?.total || 0);
            setHlBreak({ spot: Number(data.usdc_spot || 0), perp: Number(data.usdc_perp || 0) });
          } else {
            const u = (data.balances || []).find((x) => x.asset === "USDT");
            bal = u ? parseFloat(u.free) + parseFloat(u.locked || 0) : 0;
            setHlBreak(null);
          }
          setExUsdt(bal);
        }).catch(() => { setExUsdt(null); setHlBreak(null); });
      } else {
        setExUsdt(null);
        setHlBreak(null);
      }
    };
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, []);

  const list = bots || [];
  const running = list.filter((b) => String(b.status || "").toLowerCase() === "running");

  // Live prices stream for running symbols — profit% ke hisab se sorting
  const runningKey = running.map((b) => b.symbol).sort().join(",");
  useEffect(() => {
    if (!runningKey) return;
    // REST seed (WS blocked ho tab bhi sorting kaam kare)
    api.get("/market/pairs?limit=200").then(({ data }) => {
      const map = {};
      (data.pairs || []).forEach((p) => { map[p.symbol] = p.last_price; });
      setPrices((prev) => ({ ...map, ...prev }));
    }).catch(() => {});
    const streams = runningKey.split(",").map((s) => `${s.toLowerCase()}@ticker`).join("/");
    let ws;
    try {
      ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`);
      ws.onmessage = (evt) => {
        try {
          const t = JSON.parse(evt.data).data;
          if (t?.s) setPrices((p) => ({ ...p, [t.s]: parseFloat(t.c) }));
        } catch {}
      };
    } catch {}
    return () => { if (ws) { try { ws.onmessage = null; ws.close(); } catch {} } };
  }, [runningKey]);

  const floatPct = (b) => {
    const avg = b.avg_price || 0;
    const qty = b.position_qty || 0;
    if (!(qty > 0 && avg > 0)) return -Infinity;
    const live = prices[b.symbol] || avg;
    return ((live - avg) / avg) * 100;
  };
  const runningSorted = [...running].sort((a, b) => floatPct(b) - floatPct(a));
  // IDLE tab: sirf PROFIT wale tokens dikhein (loss/minus wale hata diye)
  const traded = list
    .filter((b) => ((b.lifetime_buy_count || 0) > 0 || (b.lifetime_sell_count || 0) > 0)
                   && (b.cumulative_profit || 0) > 0)
    .sort((a, b) => (b.cumulative_profit || 0) - (a.cumulative_profit || 0));
  const totalProfit = list.reduce((a, b) => a + (b.cumulative_profit || 0), 0); // eslint-disable-line no-unused-vars
  const shown = filter === "idle" ? traded : runningSorted;

  return (
    <div className="trade-page min-h-screen pb-24" data-testid="trade-page">
      {/* Sticky top: header + exchange + summary + Live/Idle filter (scroll par fixed) */}
      <div className="sticky top-0 z-20 pt-4 pb-2" style={{ background: "var(--bg-base)" }}>
      {/* Header — Revenue jaisa centered */}
      <div className="px-4 grid grid-cols-[1fr_auto_1fr] items-center">
        <button onClick={() => navigate(-1)} className="p-1 justify-self-start" style={{ color: "var(--ink)" }} data-testid="trade-back">
          <ArrowLeft size={24} strokeWidth={2.4} />
        </button>
        <div className="text-center">
          <div className="font-display font-black text-2xl leading-tight" style={{ color: "var(--ink)" }}>Trade</div>
          <div className="text-[11px] font-bold tracking-[0.18em]" style={{ color: "var(--text-mute)" }}>
            {list.length} BOTS · {running.length} RUNNING
          </div>
        </div>
        <div className="justify-self-end">
          <button
            onClick={() => navigate("/bot")}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-bold"
            style={CARD}
            data-testid="trade-guide-btn"
          >
            <BookOpen size={14} style={{ color: "var(--ink)" }} /> Guide
          </button>
        </div>
      </div>

      {/* Connected exchange */}
      <div className="px-4 mt-4">
        <button
          onClick={() => navigate("/bind-api")}
          className="w-full flex items-center gap-3 rounded-xl px-3 py-3 text-left transition active:scale-[0.995]"
          style={CARD}
          data-testid="trade-exchange-card"
        >
          <div className="relative w-10 h-10 rounded-full overflow-hidden flex items-center justify-center shrink-0" style={{ background: exMeta.color || "#F3BA2F" }}>
            <span className="text-[13px] font-black text-white">{exMeta.mono || "B"}</span>
            <img
              src={exMeta.logo}
              alt={exMeta.name}
              className="absolute inset-0 w-full h-full object-cover"
              onError={(e) => { e.currentTarget.style.display = "none"; }}
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-black" style={{ color: "var(--ink)" }}>{exMeta.name}</div>
            <div className="text-[11px]" style={{ color: "var(--text-mute)" }}>Tap to manage your API</div>
          </div>
          <div className="flex flex-col items-end shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ background: bind?.bound ? "var(--good)" : "#9CA3AF" }} />
              <span className="text-[13px] font-black" style={{ color: bind?.bound ? "var(--good)" : "var(--text-mute)" }}>
                {bind?.bound ? "Live" : "Demo"}
              </span>
              <ChevronRight size={16} style={{ color: "var(--ink)" }} />
            </div>
            {bind?.bound && exUsdt !== null && (
              <div className="text-[12px] font-black tabular-nums mt-0.5" style={{ color: "var(--ink)" }} data-testid="exchange-usdt-balance">
                {exUsdt.toFixed(2)} <span className="text-[9px] font-bold" style={{ color: "var(--text-mute)" }}>{exMeta.quote || "USDT"}</span>
              </div>
            )}
            {bind?.bound && hlBreak && hlBreak.spot <= 0 && hlBreak.perp > 0 && (
              <div className="text-[9px] font-bold tabular-nums mt-0.5 text-right leading-tight" style={{ color: "var(--warn, #F59E0B)" }} data-testid="hl-balance-breakdown">
                Perp {hlBreak.perp.toFixed(2)} → transfer to Spot
              </div>
            )}
          </div>
        </button>
      </div>

      {/* Connect-exchange prompt — jab tak koi exchange bind nahi, trade nahi lagega */}
      {connected === false && (
        <div className="px-4 mt-3">
          <button
            onClick={() => navigate("/bind-api")}
            className="w-full flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-left"
            style={{ background: "rgba(245,158,11,0.10)", border: "1px solid rgba(245,158,11,0.35)", touchAction: "manipulation" }}
            data-testid="trade-connect-banner"
          >
            <Link2 size={20} style={{ color: "#B45309" }} className="shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-[12.5px] font-black" style={{ color: "#B45309" }}>Connect an exchange to start trading</div>
              <div className="text-[10.5px] font-semibold mt-0.5" style={{ color: "#B45309", opacity: 0.85 }}>
                Bind Binance, KuCoin, LBank or Hyperliquid — no bot will trade until then. Tap to connect.
              </div>
            </div>
            <ChevronRight size={18} style={{ color: "#B45309" }} className="shrink-0" />
          </button>
        </div>
      )}

      {/* Filter */}
      <div className="px-4 mt-3">
        <div className="flex rounded-full p-1" style={{ background: "var(--surface-3)", border: "1px solid var(--border)" }} data-testid="trade-filter">
          {[
            { id: "live", label: "Live", n: running.length, dot: true },
            { id: "idle", label: "Idle", n: traded.length },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-full text-[13px] font-bold transition-all"
              style={filter === f.id ? { background: "linear-gradient(90deg, #2563EB, #10B981)", color: "#fff" } : { color: "var(--text)" }}
              data-testid={`trade-filter-${f.id}`}
            >
              {f.dot && <span className="w-1.5 h-1.5 rounded-full" style={{ background: "var(--good)" }} />}
              {f.label} <span style={{ opacity: 0.7 }}>{f.n}</span>
            </button>
          ))}
        </div>
      </div>
      </div>

      {/* Bot cards */}
      <div className="px-4 mt-3 space-y-2" data-testid="trade-bot-list">
        {bots === null ? (
          <div className="text-center text-sm py-10" style={{ color: "var(--text-mute)" }}>Loading…</div>
        ) : shown.length === 0 ? (
          <div className="text-center text-sm py-10 rounded-xl" style={{ ...CARD, color: "var(--text-mute)" }} data-testid="trade-empty">
            {filter === "idle" ? "No trade history yet" : "No bots here — create one below"}
          </div>
        ) : filter === "idle" ? (
          shown.map((b) => <HistoryRow key={b.symbol} bot={b} />)
        ) : (
          shown.map((b) => <BotRow key={b.symbol} bot={b} onDone={reloadBots} />)
        )}
      </div>

      {/* New Bot */}
      <div className="px-4 mt-4">
        <button
          onClick={() => navigate("/market")}
          className="w-full flex items-center justify-center gap-2 py-3.5 rounded-full text-[15px] font-black text-white transition active:scale-[0.99]"
          style={{ background: "linear-gradient(90deg, #2563EB, #10B981)" }}
          data-testid="trade-new-bot"
        >
          <Plus size={18} strokeWidth={3} /> New Bot
        </button>
      </div>
    </div>
  );
}
