export type Business = { id: string; name: string; description: string; level: number; owned: boolean; price: number; incomePerHour: number; upkeepPerHour: number };
export type GameState = { player: { name: string; level: number; cash: number; netWorth: number }; businesses: Business[]; lastUpdated: string };

let state: GameState = {
  player: { name: "NEW TYCOON", level: 1, cash: 1_000_000, netWorth: 1_000_000 },
  businesses: [
    { id: "coffee", name: "Maison Coffee", description: "A premium city coffee house.", level: 0, owned: false, price: 125_000, incomePerHour: 8_500, upkeepPerHour: 1_200 },
    { id: "agency", name: "Blackline Agency", description: "A boutique creative agency.", level: 0, owned: false, price: 350_000, incomePerHour: 22_000, upkeepPerHour: 4_000 },
    { id: "hotel", name: "Aurelia Hotel", description: "A five-star destination hotel.", level: 0, owned: false, price: 900_000, incomePerHour: 62_000, upkeepPerHour: 15_000 }
  ],
  lastUpdated: new Date().toISOString()
};

function snapshot(): GameState {
  const assets = state.businesses.filter(b => b.owned).reduce((sum, b) => sum + b.price, 0);
  return { ...state, player: { ...state.player, netWorth: state.player.cash + assets }, businesses: state.businesses.map(b => ({ ...b })) };
}
export function getDemoState() { return snapshot(); }

export function buyBusiness(id: string): { ok: true; state: GameState } | { ok: false; error: string } {
  const business = state.businesses.find(b => b.id === id);
  if (!business) return { ok: false, error: "Business not found" };
  if (business.owned) return { ok: false, error: "You already own this business" };
  if (state.player.cash < business.price) return { ok: false, error: "Not enough game cash" };
  state.player.cash -= business.price;
  business.owned = true;
  business.level = 1;
  state.lastUpdated = new Date().toISOString();
  return { ok: true, state: snapshot() };
}

export function upgradeBusiness(id: string): { ok: true; state: GameState } | { ok: false; error: string } {
  const business = state.businesses.find(b => b.id === id);
  if (!business?.owned) return { ok: false, error: "You do not own this business" };
  const cost = Math.round(business.price * (0.55 + business.level * 0.35));
  if (state.player.cash < cost) return { ok: false, error: "Not enough game cash" };
  state.player.cash -= cost;
  business.level += 1;
  business.incomePerHour = Math.round(business.incomePerHour * 1.65);
  business.upkeepPerHour = Math.round(business.upkeepPerHour * 1.25);
  state.lastUpdated = new Date().toISOString();
  return { ok: true, state: snapshot() };
}