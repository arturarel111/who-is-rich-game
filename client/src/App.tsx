import { useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Building2, Crown, Gem, Landmark, Menu, Plus, ShieldCheck, Sparkles, Trophy, Wallet, Zap } from "lucide-react";

type Business = { id: string; name: string; description: string; level: number; owned: boolean; price: number; incomePerHour: number; upkeepPerHour: number };
type State = { player: { name: string; level: number; cash: number; netWorth: number }; businesses: Business[]; lastUpdated: string };
type Tab = "overview" | "business" | "market" | "ranking" | "profile";
const telegramHeaders = () => ({ "x-telegram-init-data": window.Telegram?.WebApp?.initData || "" });
const money = (n: number) => "$" + new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);

export default function App() {
  const [tab, setTab] = useState<Tab>("overview");
  const [game, setGame] = useState<State | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [apiOnline, setApiOnline] = useState(false);

  async function refresh() {
    try {
      const r = await fetch("/api/game/state", { headers: telegramHeaders() });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "API unavailable");
      setGame(data);
      setApiOnline(true);
    } catch (e) { setApiOnline(false); setNotice(e instanceof Error ? e.message : "Unable to connect"); }
  }
  useEffect(() => { void refresh(); }, []);

  async function act(kind: "buy" | "upgrade", id: string) {
    setBusy(id); setNotice("");
    try {
      const r = await fetch(`/api/game/business/${kind}`, { method: "POST", headers: { "Content-Type": "application/json", ...telegramHeaders() }, body: JSON.stringify({ businessId: id }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Action failed");
      setGame(data); setNotice(kind === "buy" ? "Business acquired. Your empire is growing." : "Upgrade complete. Revenue capacity increased.");
    } catch (e) { setNotice(e instanceof Error ? e.message : "Something went wrong"); }
    finally { setBusy(null); }
  }

  const hourly = useMemo(() => game?.businesses.filter(b => b.owned).reduce((n, b) => n + b.incomePerHour - b.upkeepPerHour, 0) ?? 0, [game]);
  const nav = [{ id: "overview" as const, label: "Overview", icon: Landmark }, { id: "business" as const, label: "Business", icon: Building2 }, { id: "market" as const, label: "Market", icon: Gem }, { id: "ranking" as const, label: "Ranking", icon: Trophy }, { id: "profile" as const, label: "Profile", icon: Crown }];

  return <main className="app-shell">
    <header className="topbar"><a className="brand" onClick={() => setTab("overview")}><span className="brand-mark">W</span><span>WHO IS <b>RICH</b><small>BUILD YOUR EMPIRE</small></span></a><div className="top-actions"><span className="online-dot"/><span className="status">{apiOnline ? "LIVE · POSTGRES" : "CONNECTING"}</span><button className="icon-btn" aria-label="Menu"><Menu size={19}/></button></div></header>
    <section className="hero">
      <div className="hero-copy"><div className="eyebrow"><Sparkles size={13}/> THE EMPIRE STARTS HERE</div><h1>YOUR LEGACY.<br/><em>YOUR RULES.</em></h1><p>Build a business empire. Acquire rare assets. Rise above the rest.</p><div className="hero-tag"><ShieldCheck size={14}/> VIRTUAL ECONOMY · NO REAL-MONEY VALUE</div></div>
      <div className="hero-art"><div className="orbital o1"/><div className="orbital o2"/><div className="monogram">W<span>R</span></div><div className="hero-caption">EST. MMXXVI <i/> PRIVATE WEALTH CLUB</div></div>
    </section>
    {notice && <div className={notice.includes("complete") || notice.includes("acquired") ? "notice success" : "notice"}>{notice}<button onClick={() => setNotice("")}>×</button></div>}
    {game ? <>
      <section className="welcome-row"><div><div className="eyebrow">WELCOME BACK</div><h2>{game.player.name}</h2><span className="muted">Level {game.player.level} · Emerging Entrepreneur</span></div><div className="level-chip"><Crown size={15}/> LEVEL {game.player.level}</div></section>
      <section className="stats-grid">
        <article className="stat-card primary"><div className="stat-head"><span>AVAILABLE CASH</span><Wallet size={17}/></div><strong>{money(game.player.cash)}</strong><small><span className="gold-dot"/> Liquid game capital</small></article>
        <article className="stat-card"><div className="stat-head"><span>NET WORTH</span><Landmark size={17}/></div><strong>{money(game.player.netWorth)}</strong><small>Total estimated assets</small></article>
        <article className="stat-card"><div className="stat-head"><span>NET HOURLY</span><Zap size={17}/></div><strong className={hourly >= 0 ? "positive" : "negative"}>{hourly >= 0 ? "+" : ""}{money(hourly)}</strong><small>From owned businesses</small></article>
      </section>
      <div className="section-heading"><div><div className="eyebrow">YOUR PORTFOLIO</div><h3>{tab === "business" ? "Business portfolio" : tab === "market" ? "Asset marketplace" : tab === "ranking" ? "Global ranking" : tab === "profile" ? "Your profile" : "Empire overview"}</h3></div><span className="section-count">{game.businesses.filter(b => b.owned).length} OWNED</span></div>
      {tab === "overview" || tab === "business" ? <section className="business-list">{game.businesses.map(b => <article className="business-card" key={b.id}><div className="business-icon"><Building2 size={22}/></div><div className="business-info"><div className="business-title">{b.name} {b.owned && <span className="owned-pill">OWNED · LVL {b.level}</span>}</div><p>{b.description}</p><div className="business-metrics"><span><ArrowUpRight size={13}/> {money(b.incomePerHour)}/h revenue</span><span><ArrowDownLeft size={13}/> {money(b.upkeepPerHour)}/h costs</span></div></div><div className="business-action">{b.owned ? <><b>{money(b.price)}</b><button disabled={busy === b.id} onClick={() => void act("upgrade", b.id)}>{busy === b.id ? "..." : "UPGRADE"}</button></> : <><b>{money(b.price)}</b><button disabled={busy === b.id || game.player.cash < b.price} onClick={() => void act("buy", b.id)}>{busy === b.id ? "..." : "ACQUIRE"}</button></>}</div></article>)}</section> : <section className="empty-panel"><div className="empty-icon">{tab === "market" ? <Gem/> : tab === "ranking" ? <Trophy/> : <Crown/>}</div><h3>{tab === "market" ? "The marketplace is opening" : tab === "ranking" ? "The leaderboard is being prepared" : "A name worth remembering"}</h3><p>{tab === "market" ? "Player-to-player trading and collectible assets are coming in the next build." : tab === "ranking" ? "Global rankings will appear when player accounts go live." : "Your profile, achievements and personal milestones will live here."}</p><span className="coming-soon">COMING IN THE NEXT RELEASE</span></section>}
      <section className="tip-card"><div className="tip-icon"><Plus size={18}/></div><div><b>Think like an owner.</b><p>Acquire a business, reinvest its capacity and grow your net worth over time.</p></div></section>
    </> : <div className="loading"><div className="loader"/><p>Preparing your empire…</p></div>}
    <nav className="bottom-nav">{nav.map(item => { const Icon = item.icon; return <button key={item.id} className={tab === item.id ? "nav-item active" : "nav-item"} onClick={() => setTab(item.id)}><Icon size={19}/><span>{item.label}</span></button>; })}</nav>
    <footer>WHO IS RICH <span>·</span> A VIRTUAL ECONOMIC SIMULATION <span>·</span> 2026</footer>
  </main>;
}