import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { X, Calendar, ChevronDown, Wallet, CalendarDays, FileText, Coins, Layers, BarChart3, TrendingUp, Settings, Bot, Copy, Check } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import api from "@/lib/api";
import { fmtUSD, fmtNum, shortSymbol } from "@/lib/format";
import CoinIcon from "@/components/CoinIcon";

const filters = ["ALL", "SELL", "BUY"];
const monoNum = { fontVariantNumeric: "tabular-nums" };
const EX_NAME = { binance: "Binance", kucoin: "KuCoin", lbank: "LBank", hyperliquid: "Hyperliquid" };
const EX_COLOR = { binance: "#F59E0B", kucoin: "#24AE8F", lbank: "#1E88E5", hyperliquid: "#0B3B36" };
const EX_LOGO = {
  binance: "https://coin-images.coingecko.com/markets/images/52/small/binance.jpg",
  kucoin: "https://coin-images.coingecko.com/markets/images/61/small/kucoin.png",
  lbank: "https://coin-images.coingecko.com/markets/images/118/small/LBank_200_200.png?1757347528",
  hyperliquid: "https://customer-assets-lxgj4vgw.emergentagent.net/job_tgx-api-gateway/artifacts/c48ff1bb886e9d5b_logo.png",
};
const ExBadge = ({ ex, size = 11 }) => {
  const id = EX_NAME[ex] ? ex : "binance";
  return (
    <span className="flex items-center gap-1 text-[8px] uppercase tracking-widest text-[color:var(--text-mute)] font-bold">
      <span className="rounded-full overflow-hidden shrink-0 flex items-center justify-center" style={{ width: size, height: size, background: EX_COLOR[id] }}>
        <img src={EX_LOGO[id]} alt={EX_NAME[id]} className="w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />
      </span>
      {EX_NAME[id]}
    </span>
  );
};

const fmtDateIST = (iso) => {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
};
const fmtTimeIST = (iso) => {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  });
};
const fmtFullIST = (iso) => (iso ? `${fmtDateIST(iso)} · ${fmtTimeIST(iso)} IST` : "");

const BinanceLogo = ({ size = 12 }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2500 2500" width={size} height={size} aria-hidden>
    <path fill="#F59E0B" d="M764.48,1050.52,1250,565l485.75,485.73,282.5-282.5L1250,0,482,768l282.49,282.5M0,1250l282.51-282.51L565,1250,282.5,1532.49Zm764.48,199.51L1250,1935l485.74-485.72,282.65,282.35h0l-768,768.13L482,1732.01l-.14-.15,282.62-282.35M1935,1250l282.5-282.51L2500,1250l-282.5,282.5Z" />
    <path fill="#F59E0B" d="M1536.52,1249.85h.12L1250,963.19,1038.13,1175h0l-24.34,24.35-50.2,50.21-.4.39.4.41L1250,1536.81l286.66-286.66.14-.16-.26-.14" />
  </svg>
);

function WalletBar({ wallet }) {
  if (!wallet) return null;
  return (
    <div className="px-4">
      <div
        className="rounded-xl border border-[color:var(--gold)]/30 p-2.5 bg-gradient-to-br from-[color:var(--gold)]/10 to-[color:var(--bg-base)] backdrop-blur-xl flex items-center gap-2.5"
        data-testid="wallet-balance-card"
      >
        <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/40 flex items-center justify-center shrink-0">
          <Wallet size={16} className="text-[#F59E0B]" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="rounded-full overflow-hidden shrink-0 flex items-center justify-center" style={{ width: 12, height: 12, background: EX_COLOR[wallet.exchange] || "#F59E0B" }}>
              <img src={EX_LOGO[wallet.exchange] || EX_LOGO.binance} alt="" className="w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />
            </span>
            <div className="text-[8px] uppercase tracking-widest font-bold" style={{ color: EX_COLOR[wallet.exchange] || "#F59E0B" }}>
              {EX_NAME[wallet.exchange] || "Binance"} Spot
            </div>
            <span
              className={`text-[7px] uppercase tracking-widest font-bold px-1 py-px rounded-full leading-none ${wallet.connected ? "bg-[color:var(--good)]/15 text-[color:var(--good)] border border-[color:var(--good)]/40" : "bg-[color:var(--text)]/5 text-[color:var(--text-mute)] border border-[color:var(--border)]"}`}
            >
              {wallet.connected ? `Live · ${wallet.mode?.toUpperCase()}` : "Demo"}
            </span>
          </div>
          <div
            className="font-mono font-black text-[16px] tabular-nums mt-0.5 leading-none text-[color:var(--text)]"
            style={monoNum}
            data-testid="wallet-usdt-balance"
          >
            {fmtUSD(wallet.usdt_balance || 0)}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Transactions() {
  const [rows, setRows] = useState(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      if (p.get("symbol") || p.get("date")) return [];
      return JSON.parse(localStorage.getItem("tgx_txns_cache") || "[]");
    } catch { return []; }
  });
  const [wallet, setWallet] = useState(null);
  const [f, setF] = useState("ALL");
  const [openId, setOpenId] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const symbolFilter = (searchParams.get("symbol") || "").toUpperCase();
  const dateFilter = searchParams.get("date") || "";
  const hasFilter = !!(symbolFilter || dateFilter);

  useEffect(() => {
    const params = new URLSearchParams();
    if (symbolFilter) params.set("symbol", symbolFilter);
    if (dateFilter) params.set("date", dateFilter);
    const qs = params.toString();
    const url = qs ? `/transactions?${qs}` : "/transactions";
    api.get(url).then(({ data }) => {
      setRows(data);
      if (!symbolFilter && !dateFilter) {
        try { localStorage.setItem("tgx_txns_cache", JSON.stringify((data || []).slice(0, 200))); } catch {}
      }
    });
    api.get("/wallet/spot").then(({ data }) => setWallet(data)).catch(() => {});
    setOpenId(null);
  }, [symbolFilter, dateFilter]);

  const filtered = rows.filter((r) => (f === "ALL" ? true : r.side === f));
  const clearFilter = (key) => {
    const next = new URLSearchParams(searchParams);
    next.delete(key);
    setSearchParams(next);
  };
  const dateLabel = dateFilter ? fmtDateIST(dateFilter + "T00:00:00Z") : "";

  return (
    <div className="pb-24">
      <PageHeader
        title="Trade History"
        subtitle={
          dateFilter
            ? `${dateLabel} · Every Buy & Sell`
            : symbolFilter
              ? `${shortSymbol(symbolFilter)} · Every Buy & Sell`
              : "Every Buy & Sell · Latest First"
        }
        showBack={hasFilter}
        onBack={() => navigate("/revenue")}
      />

      <WalletBar wallet={wallet} />

      {/* Filter chips */}
      {hasFilter && (
        <div className="px-4 mt-3" data-testid="filter-active">
          <div className="flex items-center gap-2 flex-wrap">
            {symbolFilter && (
              <div
                className="flex items-center gap-2 rounded-full border border-[color:var(--primary)]/40 bg-[color:var(--primary)]/10 pl-2 pr-1 py-1 text-xs"
                data-testid="symbol-filter-active"
              >
                <CoinIcon symbol={symbolFilter} size={16} />
                <span className="font-bold uppercase tracking-widest text-[color:var(--primary)]">
                  {shortSymbol(symbolFilter)}
                </span>
                <button
                  onClick={() => clearFilter("symbol")}
                  data-testid="clear-symbol-filter"
                  className="ml-1 w-5 h-5 rounded-full bg-[color:var(--text)]/10 flex items-center justify-center hover:bg-[color:var(--text)]/15"
                  aria-label="Clear symbol"
                >
                  <X size={10} />
                </button>
              </div>
            )}
            {dateFilter && (
              <div
                className="flex items-center gap-2 rounded-full border border-[color:var(--warn)]/40 bg-[color:var(--gold)]/10 pl-2.5 pr-1 py-1 text-xs"
                data-testid="date-filter-active"
              >
                <Calendar size={11} className="text-[color:var(--warn)]" />
                <span className="font-bold uppercase tracking-widest text-[color:var(--warn)]" style={monoNum}>
                  {dateLabel}
                </span>
                <button
                  onClick={() => clearFilter("date")}
                  data-testid="clear-date-filter"
                  className="ml-1 w-5 h-5 rounded-full bg-[color:var(--text)]/10 flex items-center justify-center hover:bg-[color:var(--text)]/15"
                  aria-label="Clear date"
                >
                  <X size={10} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SIDE toggle */}
      <div className="px-4 mt-3 flex gap-2">
        {filters.map((x) => (
          <button
            key={x}
            onClick={() => {
              setF(x);
              setOpenId(null);
            }}
            data-testid={`filter-${x}`}
            className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest border transition ${
              f === x
                ? x === "SELL"
                  ? "bg-[color:var(--bad)] text-white border-[color:var(--bad)]"
                  : x === "BUY"
                    ? "bg-[color:var(--good)] text-white border-[color:var(--good)]"
                    : "bg-[color:var(--primary)] text-white border-[color:var(--primary)]"
                : "bg-[color:var(--text)]/5 text-[color:var(--text-mute)] border-[color:var(--border)] hover:bg-[color:var(--text)]/10"
            }`}
          >
            {x}
          </button>
        ))}
      </div>

      {/* HiTechBot-style thin trade cards */}
      <div className="px-4 mt-3 space-y-1.5" data-testid="tx-list">
        {filtered.length === 0 && (
          <div className="text-center text-sm text-[color:var(--text-mute)] py-12" data-testid="empty-tx">
            {f === "ALL"
              ? "No transactions in this view."
              : `No ${f.toLowerCase()} transactions in this view.`}
          </div>
        )}
        {filtered.map((t) => {
          const isOpen = openId === t.id;
          const isSell = t.side === "SELL";
          const sideColor = isSell ? "#F87171" : "var(--good)";
          const sideSolid = isSell ? "#F87171" : "#10B981";
          const sideFaint = isSell ? "rgba(248,113,113,0.35)" : "rgba(16,185,129,0.35)";
          const profitPositive = (t.profit || 0) >= 0;
          return (
            <div
              key={t.id}
              data-testid={`tx-row-${t.id}`}
              style={{
                border: `1.5px solid ${sideFaint}`,
                borderLeft: `4px solid ${sideSolid}`,
              }}
              className={`app-card rounded-xl overflow-hidden transition ${
                isOpen ? "!border-[color:var(--primary)]/50" : "hover:border-[color:var(--primary)]/30"
              }`}
            >
              <button
                onClick={() => setOpenId(isOpen ? null : t.id)}
                data-testid={`tx-toggle-${t.id}`}
                className="w-full py-2 px-2.5 flex items-start gap-2.5 text-left"
              >
                <CoinIcon symbol={t.symbol} size={26} className="shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  {/* Top row: pair + side pill + BINANCE */}
                  <div className="flex items-center gap-1.5 leading-none">
                    <span className="font-bold text-[12px]">{shortSymbol(t.symbol)}/USDT</span>
                    <span
                      className="text-[8px] uppercase tracking-widest font-black px-1.5 py-0.5 rounded leading-none"
                      style={{
                        background: sideColor,
                        color: "#fff",
                      }}
                    >
                      {t.side}
                    </span>
                    <ExBadge ex={t.exchange || wallet?.exchange} size={11} />
                  </div>
                  {/* Price row */}
                  <div className="flex items-baseline gap-1.5 mt-1" style={monoNum}>
                    <span
                      className="font-mono font-extrabold text-[15px] leading-none"
                      style={{ color: "var(--text)" }}
                    >
                      {fmtNum(t.price, t.price < 1 ? 4 : 2)}
                    </span>
                  </div>
                  {/* Description */}
                  <div className="text-[9px] text-[color:var(--text-mute)] mt-0.5 leading-none">
                    Average {t.side} in price USDT
                  </div>
                  {/* Date + Time UTC */}
                  <div
                    className="text-[9px] text-[color:var(--text-mute)] mt-1 leading-none"
                    style={monoNum}
                  >
                    {fmtDateIST(t.created_at)} · {fmtTimeIST(t.created_at).slice(0, 5)} IST
                  </div>
                </div>

                {/* Right-side profit / amount block */}
                <div className="flex flex-col items-end shrink-0 pl-2" style={monoNum}>
                  {isSell ? (
                    <>
                      <div className="text-[8px] uppercase tracking-widest text-[color:var(--text-mute)] font-bold leading-none">
                        Profit
                      </div>
                      <div
                        className={`font-mono font-extrabold text-[13px] leading-none mt-1 ${profitPositive ? "text-[color:var(--good)]" : "text-[color:var(--bad)]"}`}
                        data-testid={`tx-profit-${t.id}`}
                      >
                        {profitPositive ? "+" : ""}${(t.profit || 0).toFixed(2)}
                      </div>
                      {(() => {
                        // ROI = profit / cost_basis * 100 where cost = amount - profit.
                        // Guard against garbage data (avg_price=0 stale bots) that
                        // would otherwise produce insane percentages by capping the
                        // display at ±999.99% and hiding it when cost is unreliable.
                        const profit = t.profit || 0;
                        const cost = t.amount - profit;
                        if (!t.quantity || cost <= 0.01) return null;
                        const roi = (profit / cost) * 100;
                        if (!isFinite(roi) || Math.abs(roi) > 500) return null;
                        return (
                          <div
                            className={`text-[9px] font-mono font-bold leading-none mt-0.5 ${profitPositive ? "text-[color:var(--good)]" : "text-[color:var(--bad)]"}`}
                            data-testid={`tx-roi-${t.id}`}
                          >
                            {profitPositive ? "+" : ""}{roi.toFixed(2)}%
                          </div>
                        );
                      })()}
                    </>
                  ) : (
                    <>
                      <div className="text-[8px] uppercase tracking-widest text-[color:var(--text-mute)] font-bold leading-none">
                        Amount
                      </div>
                      <div className="font-mono font-extrabold text-[13px] leading-none mt-1 text-[color:var(--text)]">
                        ${fmtNum(t.amount, 2)}
                      </div>
                    </>
                  )}
                  <ChevronDown
                    size={12}
                    className={`text-[color:var(--text-mute)] mt-1.5 transition ${isOpen ? "rotate-180" : ""}`}
                  />
                </div>
              </button>

              {isOpen && (
                <div
                  className="px-3.5 pb-1 pt-0.5 border-t border-[color:var(--border-soft)] bg-white"
                  data-testid={`tx-detail-${t.id}`}
                  style={monoNum}
                >
                  <KV icon={CalendarDays} label="Date" value={fmtFullIST(t.created_at)} />
                  <KV
                    icon={FileText}
                    label="Order Number"
                    value={t.binance_order_id ? String(t.binance_order_id) : t.id.slice(0, 8) + "…" + t.id.slice(-4)}
                    copyable
                  />
                  <KV icon={Coins} label={`Filled Quantity (${shortSymbol(t.symbol)})`} value={fmtNum(t.quantity, 8)} />
                  <KV icon={Layers} label="Deal Amount (USDT)" value={fmtUSD(t.amount)} />
                  {isSell && t.quantity > 0 && (
                    <KV
                      icon={BarChart3}
                      label="Avg Buy Price (USDT)"
                      value={`$${fmtNum((t.amount - (t.profit || 0)) / t.quantity, 6)}`}
                      valueColor="var(--good)"
                    />
                  )}
                  {isSell && (
                    <KV
                      icon={TrendingUp}
                      label="Profit (USDT)"
                      value={`${profitPositive ? "+" : ""}${fmtUSD(t.profit || 0)}`}
                      valueColor={profitPositive ? "var(--good)" : "#F87171"}
                    />
                  )}
                  <KV icon={Settings} label="Mode" value={(t.mode || "demo").toUpperCase()} boldLabel />
                  <KV icon={Bot} label="Source" value={(t.source || "manual").toUpperCase()} boldLabel />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function KV({ icon: Icon, label, value, valueColor, copyable, boldLabel }) {
  const [copied, setCopied] = useState(false);
  const onCopy = async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* ignore */
    }
  };
  return (
    <div
      className="flex items-center py-1.5 border-b last:border-b-0"
      style={{ borderColor: "#E5E7EB" }}
    >
      {Icon && <Icon size={13} className="text-[color:var(--primary)] shrink-0 mr-2" strokeWidth={2} />}
      <span
        className={`text-[11px] w-[44%] shrink-0 text-[color:var(--text)] leading-tight ${boldLabel ? "font-bold" : "font-medium"}`}
      >
        {label}
      </span>
      <span className="text-[11px] text-[color:var(--text-mute)] mr-2 shrink-0">:</span>
      <span
        className="font-mono text-[11px] font-bold flex-1 truncate leading-tight"
        style={{ color: valueColor || "var(--text)" }}
      >
        {value}
      </span>
      {copyable && (
        <button
          onClick={onCopy}
          data-testid="copy-order-id"
          className="w-5 h-5 rounded-md hover:bg-[color:var(--text)]/10 flex items-center justify-center shrink-0 ml-1"
          aria-label="Copy"
        >
          {copied ? (
            <Check size={12} className="text-[color:var(--good)]" />
          ) : (
            <Copy size={12} className="text-[color:var(--primary)]" />
          )}
        </button>
      )}
    </div>
  );
}
