import { useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Building2, Crown, Gem, Landmark, Menu, Plus, ShieldCheck, Sparkles, Trophy, Wallet, Zap } from "lucide-react";

type Business = { id: string; name: string; description: string; level: number; owned: boolean; price: number; incomePerHour: number; upkeepPerHour: number };
type State = { player: { name: string; level: number; cash: number; netWorth: number }; businesses: Business[]; lastUpdated: string };
type Tab = "overview" | "business" | "market" | "ranking" | "profile";
const telegramHeaders = () => ({ "x-telegram-init-data": window.Telegram?.WebApp?.initData || "" });
const money = (n: number) => "$" + new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(n);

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
      if (!r.ok) throw new Error(data.error || "Сервер недоступен");
      setGame(data);
      setApiOnline(true);
    } catch (e) { setApiOnline(false); setNotice(e instanceof Error ? e.message : "Не удалось подключиться"); }
  }
  useEffect(() => { void refresh(); }, []);

  async function act(kind: "buy" | "upgrade", id: string) {
    setBusy(id); setNotice("");
    try {
      const r = await fetch(`/api/game/business/${kind}`, { method: "POST", headers: { "Content-Type": "application/json", ...telegramHeaders() }, body: JSON.stringify({ businessId: id }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Не удалось выполнить действие");
      setGame(data); setNotice(kind === "buy" ? "Бизнес приобретён. Твоя империя растёт." : "Улучшение завершено. Доходность увеличена.");
    } catch (e) { setNotice(e instanceof Error ? e.message : "Что-то пошло не так"); }
    finally { setBusy(null); }
  }

  const hourly = useMemo(() => game?.businesses.filter(b => b.owned).reduce((n, b) => n + b.incomePerHour - b.upkeepPerHour, 0) ?? 0, [game]);
  const nav = [{ id: "overview" as const, label: "Обзор", icon: Landmark }, { id: "business" as const, label: "Бизнес", icon: Building2 }, { id: "market" as const, label: "Рынок", icon: Gem }, { id: "ranking" as const, label: "Рейтинг", icon: Trophy }, { id: "profile" as const, label: "Профиль", icon: Crown }];

  return <main className="app-shell">
    <header className="topbar"><a className="brand" onClick={() => setTab("overview")}><span className="brand-mark">W</span><span>WHO IS <b>RICH</b><small>ПОСТРОЙ СВОЮ ИМПЕРИЮ</small></span></a><div className="top-actions"><span className="online-dot"/><span className="status">{apiOnline ? "В СЕТИ · POSTGRES" : "ПОДКЛЮЧЕНИЕ"}</span><button className="icon-btn" aria-label="Меню"><Menu size={19}/></button></div></header>
    <section className="hero">
      <div className="hero-copy"><div className="eyebrow"><Sparkles size={13}/> ТВОЯ ИМПЕРИЯ НАЧИНАЕТСЯ ЗДЕСЬ</div><h1>ТВОЁ НАСЛЕДИЕ.<br/><em>ТВОИ ПРАВИЛА.</em></h1><p>Создавай бизнес-империю. Покупай редкие активы. Становись богаче остальных.</p><div className="hero-tag"><ShieldCheck size={14}/> ВИРТУАЛЬНАЯ ЭКОНОМИКА · БЕЗ РЕАЛЬНОЙ ДЕНЕЖНОЙ ЦЕННОСТИ</div></div>
      <div className="hero-art"><div className="orbital o1"/><div className="orbital o2"/><div className="monogram">W<span>R</span></div><div className="hero-caption">ОСНОВАНО В 2026 · КЛУБ ЧАСТНОГО КАПИТАЛА</div></div>
    </section>
    {notice && <div className={notice.includes("завершено") || notice.includes("приобретён") ? "notice success" : "notice"}>{notice}<button onClick={() => setNotice("")}>×</button></div>}
    {game ? <>
      <section className="welcome-row"><div><div className="eyebrow">С ВОЗВРАЩЕНИЕМ</div><h2>{game.player.name}</h2><span className="muted">Уровень {game.player.level} · Начинающий предприниматель</span></div><div className="level-chip"><Crown size={15}/> УРОВЕНЬ {game.player.level}</div></section>
      <section className="stats-grid">
        <article className="stat-card primary"><div className="stat-head"><span>ДОСТУПНЫЕ СРЕДСТВА</span><Wallet size={17}/></div><strong>{money(game.player.cash)}</strong><small><span className="gold-dot"/> Свободный игровой капитал</small></article>
        <article className="stat-card"><div className="stat-head"><span>СОСТОЯНИЕ</span><Landmark size={17}/></div><strong>{money(game.player.netWorth)}</strong><small>Общая стоимость активов</small></article>
        <article className="stat-card"><div className="stat-head"><span>ЧИСТЫЙ ДОХОД В ЧАС</span><Zap size={17}/></div><strong className={hourly >= 0 ? "positive" : "negative"}>{hourly >= 0 ? "+" : ""}{money(hourly)}</strong><small>От принадлежащих тебе бизнесов</small></article>
      </section>
      <div className="section-heading"><div><div className="eyebrow">ТВОИ АКТИВЫ</div><h3>{tab === "business" ? "Твой бизнес" : tab === "market" ? "Торговая площадка" : tab === "ranking" ? "Общий рейтинг" : tab === "profile" ? "Твой профиль" : "Обзор империи"}</h3></div><span className="section-count">{game.businesses.filter(b => b.owned).length} ПРИОБРЕТЕНО</span></div>
      {tab === "overview" || tab === "business" ? <section className="business-list">{game.businesses.map(b => <article className="business-card" key={b.id}><div className="business-icon"><Building2 size={22}/></div><div className="business-info"><div className="business-title">{b.name} {b.owned && <span className="owned-pill">ТВОЙ БИЗНЕС · УР. {b.level}</span>}</div><p>{b.description}</p><div className="business-metrics"><span><ArrowUpRight size={13}/> {money(b.incomePerHour)}/ч доход</span><span><ArrowDownLeft size={13}/> {money(b.upkeepPerHour)}/ч расходы</span></div></div><div className="business-action">{b.owned ? <><b>{money(b.price)}</b><button disabled={busy === b.id} onClick={() => void act("upgrade", b.id)}>{busy === b.id ? "..." : "УЛУЧШИТЬ"}</button></> : <><b>{money(b.price)}</b><button disabled={busy === b.id || game.player.cash < b.price} onClick={() => void act("buy", b.id)}>{busy === b.id ? "..." : "КУПИТЬ"}</button></>}</div></article>)}</section> : <section className="empty-panel"><div className="empty-icon">{tab === "market" ? <Gem/> : tab === "ranking" ? <Trophy/> : <Crown/>}</div><h3>{tab === "market" ? "Рынок скоро откроется" : tab === "ranking" ? "Рейтинг игроков готовится" : "Имя, которое запомнят"}</h3><p>{tab === "market" ? "Покупка и продажа активов между игроками появятся в следующем обновлении." : tab === "ranking" ? "Глобальный рейтинг появится, когда заработают аккаунты игроков." : "Здесь будут твой профиль, достижения и личные рекорды."}</p><span className="coming-soon">ПОЯВИТСЯ В СЛЕДУЮЩЕМ ОБНОВЛЕНИИ</span></section>}
      <section className="tip-card"><div className="tip-icon"><Plus size={18}/></div><div><b>Думай как владелец.</b><p>Покупай бизнес, увеличивай его мощность и постепенно наращивай своё состояние.</p></div></section>
    </> : <div className="loading"><div className="loader"/><p>Готовим твою империю…</p></div>}
    <nav className="bottom-nav">{nav.map(item => { const Icon = item.icon; return <button key={item.id} className={tab === item.id ? "nav-item active" : "nav-item"} onClick={() => setTab(item.id)}><Icon size={19}/><span>{item.label}</span></button>; })}</nav>
    <footer>WHO IS RICH <span>·</span> ВИРТУАЛЬНАЯ ЭКОНОМИЧЕСКАЯ СИМУЛЯЦИЯ <span>·</span> 2026</footer>
  </main>;
}