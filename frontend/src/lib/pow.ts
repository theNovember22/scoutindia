export async function solvePow(email: string): Promise<{ pow_ts: string; pow_nonce: string }> {
  const clean = email.trim().toLowerCase();
  const pow_ts = String(Math.floor(Date.now() / 1000));
  const enc = new TextEncoder();

  for (let i = 0; i < 10000; i++) {
    const pow_nonce = String(i);
    const buf = await crypto.subtle.digest("SHA-256", enc.encode(`${clean}:${pow_ts}:${pow_nonce}`));
    const bytes = new Uint8Array(buf);
    if (bytes[0] === 0) {
      return { pow_ts, pow_nonce };
    }
  }
  return { pow_ts, pow_nonce: "0" };
}
