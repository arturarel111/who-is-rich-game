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
    { id: "hamster" as const, label: "Хомяк", icon: Home },
    { id: "upgrade" as const, label: "Прокачка", icon: Zap },
    { id: "tasks" as const, label: "Задания", icon: Target },
    { id: "ranking" as const, label: "Рейтинг", icon: Medal },
    { id: "profile" as const, label: "Профиль", icon: Crown }
  ];
  const shownCoins = (hamster?.coins || 0) + pending * (hamster?.tapPower || 1) * (hamster?.vipMultiplier || 1);
  const shownEnergy = Math.max(0, (hamster?.energy || 0) - pending);

  return <main className="game-shell club-shell">
    <header className="club-header">
      <div className="club-brand"><span className="brand-emblem">W</span><div><b>WHO IS RICH</b><small>HAMSTER CLUB · СЕЗОН 01</small></div></div>
      <div className="club-online"><i/> В СЕТИ</div>
    </header>

    {notice && <div className="game-notice">{notice}<button onClick={() => setNotice("")}>×</button></div>}

    {tab === "hamster" && <>{hamster ? <>
      <section className="club-welcome">
        <div><span className="club-eyebrow">ТВОЯ ЛИЧНАЯ ИМПЕРИЯ</span><h1>Пора стать<br/><em>богаче.</em></h1></div>
        <div className="club-rank"><Crown size={17}/><b>УРОВЕНЬ {Math.floor(hamster.totalTaps / 100) + 1}</b><small>НАЧИНАЮЩИЙ</small></div>
      </section>

      <section className="club-wallet">
        <div className="wallet-label"><span>ТВОЙ БАЛАНС</span><span className="wallet-live"><i/> LIVE</span></div>
        <strong><span>◈</span> {fmt(shownCoins)}</strong>
        <div className="wallet-bottom"><span>ИГРОВЫЕ МОНЕТЫ</span><span>+{fmt(hamster.passivePerHour)} / ЧАС</span></div>
      </section>

      <section className="club-vip">
        <div className="vip-emblem"><Crown size={25}/></div>
        <div className="vip-details"><b>{hamster.isVip ? "VIP-КЛУБ АКТИВЕН" : "ВСТУПИ В VIP-КЛУБ"}</b><span>{hamster.isVip ? `Двойная награда · до ${hamster.vipExpiresAt ? new Date(hamster.vipExpiresAt).toLocaleDateString("ru-RU") : "активен"}` : "Удваивай награду за каждый тап"}</span><strong>{hamster.isVip ? "ТВОЙ СТАТУС: VIP" : "300 ⭐  /  30 ДНЕЙ"}</strong></div>
        <button disabled={vipBusy || Boolean(hamster.isVip)} onClick={() => void buyVip()}>{vipBusy ? "..." : hamster.isVip ? "АКТИВЕН" : "ВСТУПИТЬ"}</button>
      </section>

      <section className="hamster-arena">
        <div className="arena-top"><span>ТВОЙ СПУТНИК</span><span className="arena-tag">✦ GOLDEN CLUB</span></div>
        <div className="arena-orbit orbit-one"/><div className="arena-orbit orbit-two"/>
        <div className="arena-spark spark-a">✦</div><div className="arena-spark spark-b">✧</div>
        <button className="hamster-tap" onClick={tap} aria-label="Нажми на хомяка и получи монеты">
          <span className="hamster-halo"/>
          <span className="hamster-mascot">🐹</span>
          <span className="hamster-tap-label">НАЖМИ НА МЕНЯ</span>
        </button>
        <div className="arena-reward"><b>+{fmt(hamster.tapPower * (hamster.vipMultiplier || 1))}</b><span>монет за нажатие</span></div>
      </section>

      <section className="club-energy">
        <div className="energy-heading"><span><Zap size={16}/> ЗАПАС ЭНЕРГИИ</span><b>{fmt(shownEnergy)} <i>/ {fmt(hamster.maxEnergy)}</i></b></div>
        <div className="energy-track"><div className="energy-fill" style={{ width: `${shownEnergy / hamster.maxEnergy * 100}%` }}/></div>
        <div className="energy-caption"><span>ВОССТАНОВЛЕНИЕ АВТОМАТИЧЕСКОЕ</span><span>1 / 3 СЕК</span></div>
      </section>

      <section className="club-stats">
        <div><span>СИЛА ТАПА</span><b>×{fmt(hamster.tapPower * (hamster.vipMultiplier || 1))}</b></div>
        <div><span>АВТОДОХОД</span><b>{fmt(hamster.passivePerHour)}<small>/ч</small></b></div>
        <div><span>ВСЕГО ТАПОВ</span><b>{fmt(hamster.totalTaps + pending)}</b></div>
      </section>
      <button className="club-upgrade" onClick={() => setTab("upgrade")}><span className="upgrade-symbol"><Zap size={20}/></span><span><b>ПРОКАЧАТЬ ХОМЯКА</b><small>Усиливай тап, энергию и доход</small></span><ChevronRight/></button>
    </> : <div className="loading-hamster">Загружаем твоего хомяка…</div>}</>}

    {tab === "upgrade" && <section className="subpage club-subpage">
      <div className="page-kicker">РАЗВИВАЙ СВОЮ ИМПЕРИЮ</div><h1>Прокачка хомяка</h1><p className="page-desc">Каждое улучшение приближает тебя к вершине рейтинга.</p>
      {hamster && <div className="upgrade-balance">◈ {fmt(hamster.coins)} монет</div>}
      {hamster && <div className="upgrade-list">
        <article className="upgrade-card"><div className="upgrade-icon">👊</div><div className="upgrade-copy"><b>Сила лапы</b><p>Больше монет за каждое нажатие</p><small>Сейчас: {hamster.tapPower} монет за тап</small></div><button disabled={busy || hamster.coins < upgradeCost("power", hamster)} onClick={() => void upgrade("power")}>УЛУЧШИТЬ<br/><b>◈ {fmt(upgradeCost("power", hamster))}</b></button></article>
        <article className="upgrade-card"><div className="upgrade-icon">⚡</div><div className="upgrade-copy"><b>Запас энергии</b><p>Увеличивает максимальную энергию</p><small>Сейчас: {fmt(hamster.maxEnergy)}</small></div><button disabled={busy || hamster.coins < upgradeCost("energy", hamster)} onClick={() => void upgrade("energy")}>УЛУЧШИТЬ<br/><b>◈ {fmt(upgradeCost("energy", hamster))}</b></button></article>
        <article className="upgrade-card"><div className="upgrade-icon">🏮</div><div className="upgrade-copy"><b>Автодоход</b><p>Хомяк приносит монеты сам</p><small>Сейчас: {fmt(hamster.passivePerHour)} в час</small></div><button disabled={busy || hamster.coins < upgradeCost("passive", hamster)} onClick={() => void upgrade("passive")}>УЛУЧШИТЬ<br/><b>◈ {fmt(upgradeCost("passive", hamster))}</b></button></article>
      </div>}
    </section>}

    {tab === "tasks" && <section className="subpage club-subpage"><div className="page-kicker">ПОЛУЧАЙ БОНУСЫ</div><h1>Задания</h1><p className="page-desc">Выполняй задания и собирай награды.</p><div className="task-card"><span>👆</span><div><b>Первый удар лапой</b><small>Сделай 100 нажатий по хомяку</small></div><em>{fmt(Math.min(hamster?.totalTaps || 0, 100))}/100</em></div><div className="task-card"><span>⚡</span><div><b>Энергия без остатка</b><small>Накопи 1 000 единиц энергии</small></div><em>{fmt(hamster?.maxEnergy || 1000)}/1 000</em></div><div className="task-card"><span>◈</span><div><b>Первые сбережения</b><small>Заработай 1 000 монет</small></div><em>{fmt(Math.min(hamster?.coins || 0, 1000))}/1 000</em></div><div className="coming-note">Новые задания и награды появятся в следующем обновлении.</div></section>}

    {tab === "ranking" && <section className="subpage club-subpage"><div className="page-kicker">КТО БОГАЧЕ ВСЕХ?</div><h1>Рейтинг игроков</h1><div className="empty-ranking">🏆<b>Твой путь к вершине начинается здесь</b><p>Скоро здесь появится общий рейтинг игроков по количеству монет.</p></div></section>}
    {tab === "profile" && <section className="subpage club-subpage"><div className="page-kicker">ТВОЯ ИГРА</div><h1>Профиль</h1><div className="profile-hamster">🐹</div><div className="profile-row"><span>Всего тапов</span><b>{fmt(hamster?.totalTaps || 0)}</b></div><div className="profile-row"><span>Монет накоплено</span><b>{fmt(hamster?.coins || 0)}</b></div><div className="profile-row"><span>Сила лапы</span><b>{hamster?.tapPower || 1}</b></div></section>}

    <nav className="club-nav">{nav.map(item => { const Icon = item.icon; return <button key={item.id} className={tab === item.id ? "selected" : ""} onClick={() => setTab(item.id)}><Icon size={20}/><span>{item.label}</span></button>; })}</nav>
    <footer className="game-footer">WHO IS RICH · HAMSTER CLUB · ИГРОВЫЕ МОНЕТЫ НЕ ИМЕЮТ РЕАЛЬНОЙ ДЕНЕЖНОЙ ЦЕННОСТИ</footer>
  </main>;
}