import { useCallback, useEffect, useRef, useState } from "react";
import { BatteryCharging, Check, ChevronRight, CircleHelp, Crown, Gift, Home, Medal, Settings, Sparkles, Target, TrendingUp, Zap } from "lucide-react";

type HamsterState = { coins: number; energy: number; maxEnergy: number; tapPower: number; passivePerHour: number; totalTaps: number; isVip?: boolean; vipExpiresAt?: string | null; vipMultiplier?: number };
type Tab = "hamster" | "upgrade" | "tasks" | "ranking" | "profile";
const headers = () => ({ "Content-Type": "application/json", "x-telegram-init-data": window.Telegram?.WebApp?.initData || "" });
const fmt = (n: number) => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(n);
const upgradeCost = (kind: "power" | "energy" | "passive", p: HamsterState) => kind === "power" ? 100 * Math.pow(2, p.tapPower - 1) : kind === "energy" ? 250 * Math.pow(2, p.maxEnergy / 1000 - 1) : 500 * Math.pow(2, p.passivePerHour / 100 - 1);

export default function App() {
  const [tab, setTab] = useState<Tab>("hamster");
  const [hamster, setHamster] = useState<HamsterState | null>(null);
  const [pending, setPending] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [vipBusy, setVipBusy] = useState(false);
  const pendingRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/panda/state", { headers: headers() });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Не удалось загрузить игру");
      setHamster(data);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Нет соединения с сервером");
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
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
      const r = await fetch("/api/panda/tap", { method: "POST", headers: headers(), body: JSON.stringify({ taps: batch }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Не удалось начислить монеты");
      setHamster(data);
    } catch (e) {
      pendingRef.current += batch;
      setPending(pendingRef.current);
      setNotice(e instanceof Error ? e.message : "Нажатия не сохранились");
    }
    if (pendingRef.current > 0) timerRef.current = setTimeout(() => { void flushTaps(); }, 150);
  }, []);

  const buyVip = async () => {
    setVipBusy(true); setNotice("");
    try {
      const r = await fetch("/api/premium/invoice", { method: "POST", headers: headers() });
      const data = await r.json();
      if (!r.ok || !data.invoiceUrl) throw new Error(data.error || "Не удалось создать счёт");
      const webApp = (window.Telegram?.WebApp as any);
      if (webApp?.openInvoice) {
        webApp.openInvoice(data.invoiceUrl, async (status: string) => {
          if (status === "paid") {
            setNotice("Платёж принят! Проверяем активацию VIP…");
            await refresh();
            setTimeout(() => { void refresh(); }, 1800);
          } else if (status === "failed") {
            setNotice("Оплата не прошла. Попробуй ещё раз.");
          }
        });
      } else {
        window.open(data.invoiceUrl, "_blank");
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Ошибка оплаты");
    } finally { setVipBusy(false); }
  };

  const tap = () => {
    if (!hamster) return;
    const available = hamster.energy - pendingRef.current;
    if (available <= 0) {
      setNotice("Хомяк устал! Энергия восстановится автоматически.");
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
      const r = await fetch("/api/panda/upgrade", { method: "POST", headers: headers(), body: JSON.stringify({ kind }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Не удалось купить улучшение");
      setHamster(data);
      setNotice("Улучшение куплено! Хомяк стал сильнее.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Не удалось купить улучшение");
    } finally { setBusy(false); }
  };

  const nav = [
    { id: "hamster" as const, label: "Главная", icon: Home },
    { id: "upgrade" as const, label: "Бизнесы", icon: Settings },
    { id: "tasks" as const, label: "Заработок", icon: Gift },
    { id: "ranking" as const, label: "Рейтинг", icon: Medal },
    { id: "profile" as const, label: "Профиль", icon: CircleHelp }
  ];
  const shownCoins = (hamster?.coins || 0) + pending * (hamster?.tapPower || 1) * (hamster?.vipMultiplier || 1);
  const shownEnergy = Math.max(0, (hamster?.energy || 0) - pending);

  const level = Math.floor((hamster?.totalTaps || 0) / 1000) + 1;
  const xp = (hamster?.totalTaps || 0) % 12000;
  const xpPercent = Math.min(100, xp / 12000 * 100);
  return <main className="game-shell ref-shell">
    <header className="ref-header"><div className="ref-brand"><span className="brand-emblem">W</span><div><b>WHO IS RICH</b><small>Кликер-экономика</small></div></div><div className="ref-online"><i/> Проект в сети</div></header>
    {notice && <div className="game-notice">{notice}<button onClick={() => setNotice("")}>×</button></div>}
    {tab === "hamster" && <>{hamster ? <>
      <section className="ref-player"><div className="ref-avatar"><span className="hamster-face">🐹</span><i>▰ ▰</i></div><div className="ref-player-main"><b>TL LLOYD</b><span>Уровень {level}</span><div className="ref-xp"><i style={{width: xpPercent + "%"}}/></div></div><div className="ref-xp-label">{fmt(xp)} / 12 000 XP</div><ChevronRight className="ref-chevron"/></section>
      <section className="ref-metrics"><div className="ref-metric"><Zap/><span>Энергия</span><b>{fmt(shownEnergy)} / {fmt(hamster.maxEnergy)}</b></div><div className="ref-metric"><TrendingUp/><span>Доход в час</span><b>+{fmt(hamster.passivePerHour)}</b></div><button className={hamster.isVip ? "ref-metric ref-premium active" : "ref-metric ref-premium"} onClick={() => !hamster.isVip && void buyVip()}><Sparkles/><span>Премиум</span><b>{hamster.isVip ? "Активен" : "300 ⭐"}</b></button></section>
      <section className="ref-balance"><div className="ref-coin">W</div><strong>{fmt(shownCoins)}</strong><span>↑ &nbsp;+{fmt(hamster.passivePerHour)} / час &nbsp; ⓘ</span></section>
      <section className="ref-hero"><div className="ref-city ref-city-left">W</div><div className="ref-city ref-city-right">✦</div><div className="ref-heli">✧</div><div className="ref-halo"/><button className="ref-hamster" onClick={tap} aria-label="Нажимай на хомяка и получай монеты"><span className="rich-mascot"><span className="mascot-glasses">▰ ▰</span>🐹<span className="mascot-jacket">W</span></span><b>☝ НАЖИМАЙ НА ХОМЯКА!</b></button></section>
      <section className="ref-shortcuts"><button onClick={() => setTab("upgrade")}><span>♙</span><b>Бизнесы</b></button><button onClick={() => setTab("upgrade")}><span>⌃</span><b>Улучшения</b></button><button onClick={() => setTab("tasks")}><span>▣</span><b>Ежедневная<br/>награда</b><i/></button><button onClick={() => setTab("tasks")}><span>☑</span><b>Квесты</b></button><button className="ref-shortcut-premium" onClick={() => void buyVip()}><span>♛</span><b>Взять<br/>премиум</b></button></section>
      <section className="ref-premium-banner"><div className="ref-crown">♛</div><div><b>ПРЕМИУМ-СТАТУС</b><span>Увеличь доход, энергию и награды<br/><strong>в 2–5 раз</strong></span></div><button onClick={() => void buyVip()} disabled={vipBusy || Boolean(hamster.isVip)}>{hamster.isVip ? "Активен" : vipBusy ? "..." : "Подключить"}</button></section>
    </> : <div className="loading-hamster">Загружаем твоего хомяка…</div>}</>}
    {tab === "upgrade" && <section className="subpage club-subpage"><div className="page-kicker">РАЗВИВАЙ СВОЮ ИМПЕРИЮ</div><h1>Улучшения и бизнесы</h1><p className="page-desc">Вкладывай монеты в рост своей империи.</p>{hamster && <div className="upgrade-balance">◈ {fmt(hamster.coins)} монет</div>}{hamster && <div className="upgrade-list"><article className="upgrade-card"><div className="upgrade-icon">👊</div><div className="upgrade-copy"><b>Сила лапы</b><p>Больше монет за нажатие</p><small>Сейчас: {hamster.tapPower}</small></div><button disabled={busy || hamster.coins < upgradeCost("power", hamster)} onClick={() => void upgrade("power")}>УЛУЧШИТЬ<br/><b>◈ {fmt(upgradeCost("power", hamster))}</b></button></article><article className="upgrade-card"><div className="upgrade-icon">⚡</div><div className="upgrade-copy"><b>Запас энергии</b><p>Больше энергии для игры</p><small>Сейчас: {fmt(hamster.maxEnergy)}</small></div><button disabled={busy || hamster.coins < upgradeCost("energy", hamster)} onClick={() => void upgrade("energy")}>УЛУЧШИТЬ<br/><b>◈ {fmt(upgradeCost("energy", hamster))}</b></button></article><article className="upgrade-card"><div className="upgrade-icon">🏮</div><div className="upgrade-copy"><b>Автодоход</b><p>Монеты даже без нажатий</p><small>Сейчас: {fmt(hamster.passivePerHour)} в час</small></div><button disabled={busy || hamster.coins < upgradeCost("passive", hamster)} onClick={() => void upgrade("passive")}>УЛУЧШИТЬ<br/><b>◈ {fmt(upgradeCost("passive", hamster))}</b></button></article></div>}</section>}
    {tab === "tasks" && <section className="subpage club-subpage"><div className="page-kicker">ПОЛУЧАЙ БОНУСЫ</div><h1>Заработок и задания</h1><div className="task-card"><span>🎁</span><div><b>Ежедневная награда</b><small>Скоро появится ежедневный бонус</small></div><em>СКОРО</em></div><div className="task-card"><span>☑</span><div><b>Первый удар лапой</b><small>Сделай 100 нажатий</small></div><em>{fmt(Math.min(hamster?.totalTaps || 0,100))}/100</em></div></section>}
    {tab === "ranking" && <section className="subpage club-subpage"><div className="page-kicker">КТО БОГАЧЕ ВСЕХ?</div><h1>Рейтинг</h1><div className="empty-ranking">🏆<b>Твой путь к вершине начинается здесь</b><p>Скоро здесь появится общий рейтинг игроков.</p></div></section>}
    {tab === "profile" && <section className="subpage club-subpage"><div className="page-kicker">ТВОЯ ИГРА</div><h1>Профиль</h1><div className="profile-hamster">🐹</div><div className="profile-row"><span>Всего тапов</span><b>{fmt(hamster?.totalTaps || 0)}</b></div><div className="profile-row"><span>Монет накоплено</span><b>{fmt(hamster?.coins || 0)}</b></div><div className="profile-row"><span>Сила лапы</span><b>{hamster?.tapPower || 1}</b></div></section>}
    <nav className="club-nav">{nav.map(item => { const Icon = item.icon; return <button key={item.id} className={tab === item.id ? "selected" : ""} onClick={() => setTab(item.id)}><Icon size={20}/><span>{item.label}</span></button>; })}</nav>
    <footer className="game-footer">WHO IS RICH · ИГРОВЫЕ МОНЕТЫ НЕ ИМЕЮТ РЕАЛЬНОЙ ДЕНЕЖНОЙ ЦЕННОСТИ</footer>
  </main>;
}