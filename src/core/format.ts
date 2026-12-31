export function fmt(n: number): string {
  const v = Math.round(n);
  const sign = v < 0 ? "-" : "";
  return sign + Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function fmt1(n: number): string {
  return n.toFixed(1).replace(".", ",");
}
