export function fields(value) {
  return value && typeof value === "object" ? value : {};
}

export function text(value) {
  return typeof value === "string" ? value.trim() || undefined : undefined;
}

export function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

export function amount(value) {
  const n = typeof value === "number" ? value : Number(text(value));
  return Number.isFinite(n) ? n : undefined;
}
