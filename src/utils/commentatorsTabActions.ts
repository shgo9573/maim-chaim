export function adjustCommentaryFontSize(current: number | undefined, delta: number): number {
  const base = Number.isFinite(current) ? current as number : 18;
  return Math.max(10, Math.min(40, Math.round(base + delta)));
}

export function toggleCommentaryNikud(current: boolean | null, globalValue: boolean): boolean {
  return !(current ?? globalValue);
}
