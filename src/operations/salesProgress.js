export function calculateSalesProgress(target, achieved) {
  const amount = Number(target);
  const booked = Number(achieved);
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(booked) || booked < 0) return null;
  return { target: amount, achieved: booked, remaining: Math.max(0, amount - booked), percentage: Math.round((booked / amount) * 100), met: booked >= amount };
}
