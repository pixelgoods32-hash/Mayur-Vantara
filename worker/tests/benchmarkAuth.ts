import { performance } from 'node:perf_hooks';
import { hashPassword, verifyPassword } from '../src/auth/crypto.ts';

async function bench(iterations: number, rounds = 5) {
  const pw = 'MayurVantaraBenchmark!2026';
  const hashTimes: number[] = [];
  const verifyTimes: number[] = [];
  let lastHash = '';

  for (let i = 0; i < rounds; i++) {
    const t0 = performance.now();
    lastHash = await hashPassword(pw, iterations);
    hashTimes.push(performance.now() - t0);

    const t1 = performance.now();
    const ok = await verifyPassword(pw, lastHash);
    verifyTimes.push(performance.now() - t1);
    if (!ok) throw new Error('Verification failed!');
  }

  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  return {
    iterations,
    avgHashMs: Number(avg(hashTimes).toFixed(2)),
    avgVerifyMs: Number(avg(verifyTimes).toFixed(2)),
    maxVerifyMs: Number(Math.max(...verifyTimes).toFixed(2)),
  };
}

async function main() {
  const results = [];
  for (const iters of [60_000, 100_000, 210_000]) {
    results.push(await bench(iters));
  }
  console.log(
    JSON.stringify(
      {
        runtime: `Node.js ${process.version} WebCrypto PBKDF2-SHA256`,
        note: 'Measured on local container CPU (not Cloudflare edge hardware). Workers Free tier enforces 10 ms CPU/invocation; Workers Paid raises CPU limit to 50 ms default (up to 30 s HTTP).',
        results,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
