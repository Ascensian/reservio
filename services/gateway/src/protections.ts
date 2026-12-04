/** Rate limiting and circuit breaker. Both keep their state in memory, per instance. */

const FENETRE_MS = 60_000;

export class Limiteur {
  private compteurs = new Map<string, number>();
  private max: number;

  constructor(max: number) {
    this.max = max;
    setInterval(() => this.compteurs.clear(), FENETRE_MS).unref();
  }

  accepte(ip: string): boolean {
    const n = (this.compteurs.get(ip) ?? 0) + 1;
    this.compteurs.set(ip, n);
    return n <= this.max;
  }
}

const ECHECS_MAX = 5;
const REPOS_MS = 10_000;

/** After 5 failures in a row, stops calling the service for 10 s, then lets one request through to test it. */
export class Disjoncteur {
  private echecs = 0;
  private ouvertJusqua = 0;

  autorise(): boolean {
    if (this.echecs < ECHECS_MAX) return true;
    if (Date.now() < this.ouvertJusqua) return false;
    this.ouvertJusqua = Date.now() + REPOS_MS; // this request is the test; the others keep waiting
    return true;
  }

  succes() {
    this.echecs = 0;
  }

  echec() {
    if (++this.echecs >= ECHECS_MAX) this.ouvertJusqua = Date.now() + REPOS_MS;
  }
}
