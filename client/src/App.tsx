import { useCallback, useEffect, useRef, useState } from "react";
import { BatteryCharging, Check, ChevronRight, CircleHelp, Crown, Gift, Home, Medal, Settings, Sparkles, Target, TrendingUp, Zap } from "lucide-react";

type HamsterState = { coins: number; energy: number; maxEnergy: number; tapPower: number; passivePerHour: number; totalTaps: number };
type Tab = "hamster" | "upgrade" | "tasks" | "ranking" | "profile";
const headers = () => ({ "Content-Type": "application/json", "x-telegram-init-data": window.Telegram?.WebApp?.initData || "" });
const fmt = (n: number) => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(n);
const upgradeCost = (kind: "power" | "energy" | "passive", p: HamsterState) => kind === "power" ? 100 * Math.pow(2, p.tapPower - 1) : kind === "energy" ? 250 * Math.pow(2, p.maxEnergy / 1000 - 1) : 500 * Math.pow(2, p.passivePerHour / 100 - 1);

export default function App() {
  const [tab, setTab] = useState<Tab>("hamster");
  const [hamster, setPanda] = useState<HamsterState | null>(null);
  const [pending, setPending] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const pendingRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/hamster/state", { headers: headers() });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Не удалось загрузить игру");
      setPanda(data);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Нет соединения с сервером");
    }
  }, []);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => { void refresh(); }, 5000);
    return () => clearInterval(id);
  }, [refresh]);

  const flushTaps = useCallback(async () => {
    if (!pendingRef.current) return;
    const batch = Math.min(20, pendingRef.current);
    pendingRef.current -= batch;
    setPending(pendingRef.current);
    try {
      const r = await fetch("/api/hamster/tap", { method: "POST", headers: headers(), body: JSON.stringify({ taps: batch }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Не удалось начислить монеты");
      setPanda(data);
    } catch (e) {
      pendingRef.current += batch;
      setPending(pendingRef.current);
      setNotice(e instanceof Error ? e.message : "Нажатия не сохранились");
    }
    if (pendingRef.current > 0) timerRef.current = setTimeout(() => { void flushTaps(); }, 150);
  }, []);

  const tap = () => {
    if (!hamster) return;
    const available = hamster.energy - pendingRef.current;
    if (available <= 0) {
      setNotice("Хомяк устала! Энергия восстановится автоматически.");
      return;
    }
    pendingRef.current += 1;
    setPending(pendingRef.current);
    setNotice("");
    if (!timerRef.current) timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void flushTaps();
    }, 300);
  };

  const upgrade = async (kind: "power" | "energy" | "passive") => {
    setBusy(true); setNotice("");
    try {
      await flushTaps();
      const r = await fetch("/api/hamster/upgrade", { method: "POST", headers: headers(), body: JSON.stringify({ kind }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Не удалось купить улучшение");
      setPanda(data);
      setNotice("Улучшение куплено! Хомяк стала сильнее.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Не удалось купить улучшение");
    } finally { setBusy(false); }
  };

  const nav = [
    { id: "hamster" as const, label: "Хомяк", icon: Home },
    { id: "upgrade" as const, label: "Прокачка", icon: Zap },
    { id: "tasks" as const, label: "Задания", icon: Target },
    { id: "ranking" as const, label: "Рейтинг", icon: Medal },
    { id: "profile" as const, label: "Профиль", icon: Crown }
  ];
  const shownCoins = (hamster?.coins || 0) + pending * (hamster?.tapPower || 1);
  const shownEnergy = Math.max(0, (hamster?.energy || 0) - pending);

  return <main className="game-shell">
    <header className="game-header">
      <div className="game-brand"><span className="brand-emblem">W</span><div><b>WHO IS RICH</b><small>HAMSTER CLUB</small></div></div>
      <div className="online-state"><i/> ИГРА В СЕТИ</div>
    </header>

    {notice && <div className="game-notice">{notice}<button onClick={() => setNotice("")}>×</button></div>}

    {tab === "hamster" && <>{hamster ? <>
      <section className="coin-balance"><div className="mini-label">ТВОИ МОНЕТЫ</div><strong>🪙 {fmt(shownCoins)}</strong><span>+{fmt(hamster.passivePerHour)} монет в час · пассивный доход</span></section>
      <section className="hamster-stage">
        <div className="stage-glow"/>
        <div className="hamster-level"> <Crown size={13}/> УРОВЕНЬ {Math.floor(hamster.totalTaps / 100) + 1}</div>
        <button className="hamster-button" onClick={tap} aria-label="Нажми на хомяка и получи монеты">
          <span className="hamster-aura"/>
          <span className="hamster-emoji">🐹</span>
          <span className="tap-hint">НАЖИМАЙ НА ХОМЯКА!</span>
        </button>
        <div className="tap-reward">+{fmt(hamster.tapPower)} <span>монет за нажатие</span></div>
      </section>
      <section className="energy-panel">
        <div className="energy-top"><span><BatteryCharging size={16}/> ЭНЕРГИЯ</span><b>{fmt(shownEnergy)} / {fmt(hamster.maxEnergy)}</b></div>
        <div className="energy-track"><div className="energy-fill" style={{ width: `${shownEnergy / hamster.maxEnergy * 100}%` }}/></div>
        <small>1 единица восстанавливается каждые 3 секунды</small>
      </section>
      <section className="quick-stats">
        <div><Zap/><b>{fmt(hamster.tapPower)}</b><small>За тап</small></div>
        <div><TrendingUp/><b>{fmt(hamster.passivePerHour)}</b><small>Монет в час</small></div>
        <div><Sparkles/><b>{fmt(hamster.totalTaps + pending)}</b><small>Всего тапов</small></div>
      </section>
      <button className="upgrade-banner" onClick={() => setTab("upgrade")}><span><Gift/> УСИЛЬ СВОЮ ХОМЯКА<small>Покупай улучшения за заработанные монеты</small></span><ChevronRight/></button>
    </> : <div className="loading-hamster">Загружаем твою хомяка…</div>}</>}

    {tab === "upgrade" && <section className="subpage">
      <div className="page-kicker">СТАНЬ СИЛЬНЕЕ</div><h1>Прокачка панды</h1><p className="page-desc">Вкладывай монеты в улучшения и зарабатывай быстрее.</p>
      {hamster && <div className="upgrade-balance">🪙 {fmt(hamster.coins)} монет</div>}
      {hamster && <div className="upgrade-list">
        <article className="upgrade-card"><div className="upgrade-icon">👊</div><div className="upgrade-copy"><b>Сила лапы</b><p>Больше монет за каждое нажатие</p><small>Сейчас: {hamster.tapPower} монет за тап</small></div><button disabled={busy || hamster.coins < upgradeCost("power", hamster)} onClick={() => void upgrade("power")}>Улучшить<br/><b>🪙 {fmt(upgradeCost("power", hamster))}</b></button></article>
        <article className="upgrade-card"><div className="upgrade-icon">⚡</div><div className="upgrade-copy"><b>Запас энергии</b><p>Увеличивает максимальную энергию</p><small>Сейчас: {fmt(hamster.maxEnergy)}</small></div><button disabled={busy || hamster.coins < upgradeCost("energy", hamster)} onClick={() => void upgrade("energy")}>Улучшить<br/><b>🪙 {fmt(upgradeCost("energy", hamster))}</b></button></article>
        <article className="upgrade-card"><div className="upgrade-icon">🏮</div><div className="upgrade-copy"><b>Автодоход</b><p>Хомяк приносит монеты сама</p><small>Сейчас: {fmt(hamster.passivePerHour)} в час</small></div><button disabled={busy || hamster.coins < upgradeCost("passive", hamster)} onClick={() => void upgrade("passive")}>Улучшить<br/><b>🪙 {fmt(upgradeCost("passive", hamster))}</b></button></article>
      </div>}
    </section>}

    {tab === "tasks" && <section className="subpage"><div className="page-kicker">ПОЛУЧАЙ БОНУСЫ</div><h1>Задания</h1><p className="page-desc">Выполняй задания и получай дополнительные монеты.</p><div className="task-card"><span>👆</span><div><b>Первый удар лапой</b><small>Сделай 100 нажатий по панде</small></div><em>{fmt(Math.min(hamster?.totalTaps || 0, 100))}/100</em></div><div className="task-card"><span>⚡</span><div><b>Энергия без остатка</b><small>Накопи 1 000 единиц энергии</small></div><em>{fmt(hamster?.maxEnergy || 1000)}/1 000</em></div><div className="task-card"><span>🪙</span><div><b>Первые сбережения</b><small>Заработай 1 000 монет</small></div><em>{fmt(Math.min(hamster?.coins || 0, 1000))}/1 000</em></div><div className="coming-note">Награды за задания подключим следующим этапом.</div></section>}

    {tab === "ranking" && <section className="subpage"><div className="page-kicker">КТО БОГАЧЕ ВСЕХ?</div><h1>Рейтинг игроков</h1><div className="empty-ranking">🏆<b>Твой путь к вершине начинается здесь</b><p>Скоро здесь появится общий рейтинг игроков по количеству монет.</p></div></section>}
    {tab === "profile" && <section className="subpage"><div className="page-kicker">ТВОЯ ИГРА</div><h1>Профиль</h1><div className="profile-hamster">🐹</div><div className="profile-row"><span>Всего тапов</span><b>{fmt(hamster?.totalTaps || 0)}</b></div><div className="profile-row"><span>Монет накоплено</span><b>{fmt(hamster?.coins || 0)}</b></div><div className="profile-row"><span>Сила лапы</span><b>{hamster?.tapPower || 1}</b></div></section>}

    <nav className="game-nav">{nav.map(item => { const Icon = item.icon; return <button key={item.id} className={tab === item.id ? "selected" : ""} onClick={() => setTab(item.id)}><Icon size={20}/><span>{item.label}</span></button>; })}</nav>
    <footer className="game-footer">WHO IS RICH · HAMSTER CLUB · ИГРОВЫЕ МОНЕТЫ НЕ ИМЕЮТ РЕАЛЬНОЙ ДЕНЕЖНОЙ ЦЕННОСТИ</footer>
  </main>;
}