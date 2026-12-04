export type Solve = { time_seconds: number | null; penalty: "OK" | "PLUS2" | "DNF" };
export function effectiveTime(s: Solve): number {
  if (s.penalty === "DNF" || s.time_seconds == null) return Infinity;
  return s.time_seconds + (s.penalty === "PLUS2" ? 2 : 0);
}
export function averageOf(solves: Solve[]): number | null {
  const valid = solves.map(effectiveTime).filter(Number.isFinite).sort((a,b)=>a-b);
  if (valid.length < solves.length - 1 || valid.length === 0) return null;
  const trimmed = valid.length >= 5 ? valid.slice(1,-1) : valid;
  return trimmed.reduce((a,b)=>a+b,0)/trimmed.length;
}
export function getRecentAverage(solvesNewestFirst: Solve[], count: 5 | 12): number | null {
  if (solvesNewestFirst.length < count) return null;
  return averageOf(solvesNewestFirst.slice(0,count));
}
export function getStats(solvesNewestFirst: Solve[]) {
  const ao5 = getRecentAverage(solvesNewestFirst,5);
  const ao12 = getRecentAverage(solvesNewestFirst,12);
  const valid = solvesNewestFirst.map(effectiveTime).filter(Number.isFinite);
  const pb = valid.length ? Math.min(...valid) : null;
  const currentAverage = averageOf(solvesNewestFirst.slice(0, Math.min(12,solvesNewestFirst.length)));
  return { ao5, ao12, pb, currentAverage };
}
export function getRankBand(avg: number | null) {
  if (avg === null || !Number.isFinite(avg)) return {label:"Chưa có dữ liệu",color:"#f4f5f7",className:"text-white"};
  if (avg < 10) return {label:"Sub 10",color:"#ef476f",className:"text-rose-500"};
  if (avg < 15) return {label:"Sub 15",color:"#79a5ff",className:"text-blue-400"};
  if (avg < 20) return {label:"Sub 20",color:"#69c77b",className:"text-green-400"};
  if (avg < 25) return {label:"Sub 25",color:"#f39a32",className:"text-orange-400"};
  if (avg < 30) return {label:"Sub 30",color:"#e6d34f",className:"text-yellow-300"};
  return {label:"30s+",color:"#f4f5f7",className:"text-white"};
}
