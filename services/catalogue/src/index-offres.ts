/** The Elasticsearch index: one document per offer, with the nights already taken. Only this file talks to Elasticsearch. */
const URL_ES = process.env.ELASTICSEARCH_URL ?? "http://localhost:9200";
const INDEX = "offres";

/** The same shape as in the monolith (docs/API.md). */
export interface Offre {
  id: string;
  partenaireId: string;
  type: "HEBERGEMENT" | "ACTIVITE";
  titre: string;
  ville: string;
  prix: number;
  actif: boolean;
  misAJourLe: string;
}

interface Document extends Offre {
  /** YYYY-MM-DD */
  nuitsPrises?: string[];
}

export interface Criteres {
  q?: string;
  ville?: string;
  type?: string;
  prixMin?: number;
  prixMax?: number;
  /** The nights of the stay. */
  nuits?: string[];
}

async function es<T>(methode: string, chemin: string, corps?: object, statutsAcceptes: number[] = []): Promise<{ statut: number; corps: T }> {
  const res = await fetch(`${URL_ES}/${chemin}`, {
    method: methode,
    headers: { "Content-Type": "application/json" },
    body: corps && JSON.stringify(corps),
    signal: AbortSignal.timeout(5_000),
  });
  const texte = await res.text();
  if (!res.ok && !statutsAcceptes.includes(res.status))
    throw new Error(`Elasticsearch ${methode} ${chemin}: ${res.status} ${texte.slice(0, 500)}`);
  return { statut: res.status, corps: JSON.parse(texte) as T };
}

// "L'été à Évian" is indexed as: ete, a, evian.
const REGLAGES = {
  settings: {
    number_of_shards: 1,
    number_of_replicas: 0,
    analysis: {
      filter: { elision_fr: { type: "elision", articles_case: true, articles: ["l", "d", "m", "t", "s", "n", "j", "c", "qu"] } },
      analyzer: { francais_simple: { type: "custom", tokenizer: "standard", filter: ["lowercase", "elision_fr", "asciifolding"] } },
    },
  },
  mappings: {
    dynamic: "strict",
    properties: {
      id: { type: "keyword" },
      partenaireId: { type: "keyword" },
      type: { type: "keyword" },
      titre: { type: "text", analyzer: "francais_simple", copy_to: "texte", fields: { tri: { type: "keyword" } } },
      ville: { type: "text", analyzer: "francais_simple", copy_to: "texte", fields: { tri: { type: "keyword" } } },
      texte: { type: "text", analyzer: "francais_simple" },
      prix: { type: "scaled_float", scaling_factor: 100 },
      actif: { type: "boolean" },
      misAJourLe: { type: "date" },
      nuitsPrises: { type: "date", format: "strict_date" },
    },
  },
};

export async function creerIndex() {
  const { statut, corps } = await es<{ error?: { type: string } }>("PUT", INDEX, REGLAGES, [400]);
  if (statut === 400 && corps.error?.type !== "resource_already_exists_exception")
    throw new Error(`Elasticsearch refused the index: ${JSON.stringify(corps.error)}`);
}

export const verifierIndex = () => es("GET", `${INDEX}/_count`);

/** Merges these fields into the offer's document, and creates it if needed. */
const fusionner = (id: string, champs: Partial<Document>) =>
  es("POST", `${INDEX}/_update/${encodeURIComponent(id)}?retry_on_conflict=3`, { doc: champs, doc_as_upsert: true });

async function document(id: string): Promise<Partial<Document> | null> {
  const { corps } = await es<{ found?: boolean; _source?: Partial<Document> }>("GET", `${INDEX}/_doc/${encodeURIComponent(id)}`, undefined, [404]);
  return corps.found ? (corps._source ?? null) : null;
}

export const enregistrerOffre = (offre: Offre) => fusionner(offre.id, offre);

export const remplacerNuits = (id: string, nuits: string[]) => fusionner(id, { nuitsPrises: nuits });

/** Read then write: safe because Kafka gives all the events of an offer, in order, to a single consumer. */
export async function modifierNuits(id: string, action: "bloquer" | "liberer", nuits: string[]) {
  const prises = new Set((await document(id))?.nuitsPrises);
  for (const n of nuits) action === "bloquer" ? prises.add(n) : prises.delete(n);
  await remplacerNuits(id, [...prises].sort());
}

function versOffre({ nuitsPrises: _, ...offre }: Document): Offre {
  return offre;
}

export async function lireOffre(id: string): Promise<Offre | null> {
  const d = await document(id);
  return d?.id ? versOffre(d as Document) : null; // without an id, only its nights have arrived so far
}

/** A stay needs every night free, an activity one free day. */
function libre(nuits: string[]) {
  return {
    bool: {
      minimum_should_match: 1,
      should: [
        { bool: { filter: [{ term: { type: "HEBERGEMENT" } }], must_not: [{ terms: { nuitsPrises: nuits } }] } },
        ...nuits.map((n) => ({ bool: { filter: [{ term: { type: "ACTIVITE" } }], must_not: [{ term: { nuitsPrises: n } }] } })),
      ],
    },
  };
}

export async function rechercher(c: Criteres): Promise<Offre[]> {
  const filter: object[] = [{ term: { actif: true } }];
  if (c.q) filter.push({ match_bool_prefix: { texte: { query: c.q, operator: "and" } } });
  if (c.ville) filter.push({ match_bool_prefix: { ville: { query: c.ville, operator: "and" } } });
  if (c.type) filter.push({ term: { type: c.type } });
  if (c.prixMin !== undefined || c.prixMax !== undefined) filter.push({ range: { prix: { gte: c.prixMin, lte: c.prixMax } } });
  if (c.nuits) filter.push(libre(c.nuits));

  const { corps } = await es<{ hits: { hits: { _source: Document }[] } }>("POST", `${INDEX}/_search`, {
    size: 1000,
    query: { bool: { filter } },
    sort: [{ "ville.tri": "asc" }, { "titre.tri": "asc" }],
  });
  return corps.hits.hits.map((h) => versOffre(h._source));
}
