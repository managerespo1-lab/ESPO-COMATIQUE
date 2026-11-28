import type { Product, ProductUnitVariant } from '../types';

export interface ParsedOrderLine {
  product: Product;
  matchedName: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  unit: string;
  stockFactor: number;
}

export interface ParsedOrderResult {
  items: ParsedOrderLine[];
  unregisteredSegments: string[];
  customerName?: string;
  deliveryRequested?: boolean;
  deliveryAddress?: string;
  source: 'local' | 'ai';
}

export interface DraftProductQuickAdd {
  name: string;
  unitPrice: number;
  costPrice: number;
  unit: string;
  stock: number;
  category: string;
}

const FRENCH_NUMBERS: Record<string, number> = {
  zero: 0,
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  treize: 13,
  quatorze: 14,
  quinze: 15,
  seize: 16,
  'dix-sept': 17,
  'dix-huit': 18,
  'dix-neuf': 19,
  vingt: 20,
  trente: 30,
  quarante: 40,
  cinquante: 50,
  soixante: 60,
  cent: 100,
  demi: 0.5,
  quart: 0.25,
};

const KNOWN_UNITS_SYNONYMS: Record<string, string> = {
  carton: 'carton',
  cartons: 'carton',
  ctn: 'carton',
  paquet: 'paquet',
  paquets: 'paquet',
  pqt: 'paquet',
  sac: 'sac',
  sacs: 'sac',
  boite: 'boîte',
  boites: 'boîte',
  bt: 'boîte',
  piece: 'pièce',
  pieces: 'pièce',
  pice: 'pièce',
  pices: 'pièce',
  pcs: 'pièce',
  unite: 'unité',
  unites: 'unité',
  kilo: 'kilo',
  kilos: 'kilo',
  kg: 'kilo',
  gramme: 'gramme',
  grammes: 'gramme',
  g: 'gramme',
  litre: 'litre',
  litres: 'litre',
  l: 'litre',
  bouteille: 'bouteille',
  bouteilles: 'bouteille',
  brique: 'brique',
  briques: 'brique',
  bidon: 'bidon',
  bidons: 'bidon',
  palette: 'palette',
  palettes: 'palette',
  casier: 'casier',
  casiers: 'casier',
  tas: 'tas',
  mesure: 'mesure',
  mesures: 'mesure',
  sachet: 'sachet',
  sachets: 'sachet',
  tube: 'tube',
  tubes: 'tube',
  pot: 'pot',
  pots: 'pot',
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function replaceFrenchNumberWords(segment: string): string {
  const preNormalized = segment
    .replace(/\bun\s+demi\b/gi, '0.5')
    .replace(/\bune\s+demie?\b/gi, '0.5')
    .replace(/\bun\s+quart\b/gi, '0.25');

  const tokens = preNormalized.split(/\s+/);
  return tokens
    .map((tok) => {
      const clean = normalizeText(tok);
      if (clean in FRENCH_NUMBERS) {
        return String(FRENCH_NUMBERS[clean]);
      }
      return tok;
    })
    .join(' ');
}

function stripOrdinalPrefix(segment: string): string {
  return segment
    .replace(/^(?:\d+\s*[.)\-:]\s+|(?:premierement|deuxiemement|troisiemement|ensuite|puis|enfin|numero\s+\d+|article\s+\d+)\s*[:,]?\s*)/i, '')
    .trim();
}

export function extractPackagingUnit(rawLabel: string): {
  unit?: string;
  strippedLabel: string;
} {
  const tokens = rawLabel.trim().split(/\s+/);
  if (tokens.length < 2) {
    return { strippedLabel: rawLabel.trim() };
  }

  const firstClean = normalizeText(tokens[0]);
  if (firstClean in KNOWN_UNITS_SYNONYMS) {
    const rest = tokens
      .slice(1)
      .join(' ')
      .replace(/^(de|du|des|d)\s+/i, '')
      .trim();
    return {
      unit: KNOWN_UNITS_SYNONYMS[firstClean],
      strippedLabel: rest || rawLabel.trim(),
    };
  }

  const lastClean = normalizeText(tokens[tokens.length - 1]);
  if (lastClean in KNOWN_UNITS_SYNONYMS && tokens.length >= 2) {
    return {
      unit: KNOWN_UNITS_SYNONYMS[lastClean],
      strippedLabel: tokens.slice(0, -1).join(' ').trim(),
    };
  }

  return { strippedLabel: rawLabel.trim() };
}

function resolveUnitPricing(
  product: Product,
  requestedUnit?: string
): { unit: string; unitPrice: number; costPrice: number; stockFactor: number } {
  if (requestedUnit) {
    const reqNorm = normalizeText(requestedUnit);
    const variant: ProductUnitVariant | undefined = (product.unitVariants || []).find(
      (v) => {
        const vNorm = normalizeText(v.unit);
        const mappedV = KNOWN_UNITS_SYNONYMS[vNorm] || vNorm;
        return vNorm === reqNorm || normalizeText(mappedV) === reqNorm;
      }
    );
    if (variant) {
      return {
        unit: variant.unit,
        unitPrice: variant.price,
        costPrice: variant.costPrice,
        stockFactor: Math.max(1, variant.stockFactor || 1),
      };
    }

    const baseNorm = normalizeText(product.unit);
    const baseMapped = KNOWN_UNITS_SYNONYMS[baseNorm] || baseNorm;
    if (baseNorm === reqNorm || normalizeText(baseMapped) === reqNorm) {
      return {
        unit: product.unit,
        unitPrice: product.unitPrice,
        costPrice: product.costPrice,
        stockFactor: 1,
      };
    }
  }

  return {
    unit: product.unit,
    unitPrice: product.unitPrice,
    costPrice: product.costPrice,
    stockFactor: 1,
  };
}

/**
 * Specific multi-word matching: "jumbo crevette" matches "Jumbo Crevette" far above "Jumbo",
 * while "jumbo" matches "Jumbo" cleanly without accidentally preferring "Jumbo Crevette".
 */
function scoreProductMatch(
  query: string,
  product: Product,
  requestedUnit?: string
): number {
  const q = normalizeText(query)
    .replace(/\b(de|du|des|d|le|la|les|l|un|une|articles?|pieces?|unites?)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!q) return 0;

  const candidates = [
    product.name,
    ...product.aliases,
    `${product.unit} ${product.name}`,
    ...(product.unitVariants || []).map((v) => `${v.unit} ${product.name}`),
  ]
    .map(normalizeText)
    .filter(Boolean);

  let best = 0;
  const qWords = q.split(' ').filter((w) => w.length >= 2);

  for (const cand of candidates) {
    if (cand === q) {
      best = 120;
      break;
    }

    const cWords = cand.split(' ').filter((w) => w.length >= 2);
    if (qWords.length === 0 || cWords.length === 0) continue;

    let matchedQ = 0;
    for (const qw of qWords) {
      if (
        cWords.some(
          (cw) =>
            cw === qw ||
            (qw.length >= 3 && (cw.startsWith(qw) || qw.startsWith(cw)))
        )
      ) {
        matchedQ += 1;
      }
    }

    let matchedC = 0;
    for (const cw of cWords) {
      if (
        qWords.some(
          (qw) =>
            qw === cw ||
            (cw.length >= 3 && (qw.startsWith(cw) || cw.startsWith(qw)))
        )
      ) {
        matchedC += 1;
      }
    }

    if (matchedQ > 0) {
      const precision = matchedQ / qWords.length;
      const recall = matchedC / cWords.length;
      const f1 = (2 * precision * recall) / (precision + recall);
      let score = Math.round(40 + f1 * 65);
      // Extra boost when ALL words in query AND candidate match
      if (matchedQ === qWords.length && matchedC === cWords.length) {
        score = Math.max(score, 112);
      } else if (cand.includes(q) && q.length >= 3) {
        score = Math.max(score, Math.round(70 + recall * 25));
      } else if (q.includes(cand) && cand.length >= 3) {
        score = Math.max(score, Math.round(65 + precision * 20));
      }
      best = Math.max(best, score);
    }
  }

  if (best >= 50 && requestedUnit) {
    const reqNorm = normalizeText(requestedUnit);
    const hasUnit =
      normalizeText(product.unit) === reqNorm ||
      (product.unitVariants || []).some((v) => normalizeText(v.unit) === reqNorm);
    if (hasUnit) best += 10;
  }

  return best;
}

function findBestProduct(
  label: string,
  products: Product[],
  requestedUnit?: string
): Product | undefined {
  if (products.length === 0) return undefined;
  let bestProduct: Product | undefined;
  let bestScore = 0;
  for (const p of products) {
    const s = scoreProductMatch(label, p, requestedUnit);
    if (s > bestScore) {
      bestScore = s;
      bestProduct = p;
    }
  }
  return bestScore >= 52 ? bestProduct : undefined;
}

/**
 * Parses a full voice or written invoice order strictly in 1st-to-last sequence
 * against registered catalog products only.
 */
export function parseOrderLocally(
  rawInput: string,
  products: Product[]
): ParsedOrderResult {
  const cleaned = replaceFrenchNumberWords(rawInput.trim());
  const normalizedFull = normalizeText(cleaned);

  const deliveryRequested =
    /\b(livraison|livrer|livre|expedier|envoyer)\b/.test(normalizedFull);

  const rawSegments = cleaned
    .split(/\s*(?:\+|,|;|\n|\bet\b|\bpuis\b|\bensuite\b|\bavec\b)\s*/i)
    .map(stripOrdinalPrefix)
    .filter(Boolean);

  const items: ParsedOrderLine[] = [];
  const unregisteredSegments: string[] = [];

  for (const segment of rawSegments) {
    const strippedPriceSegment = segment
      .replace(/\s+(?:a|à)\s+\d+(?:[.,]\d+)?\s*(?:fcfa|cdf|fc|f|€|eur|mad|\$)?$/i, '')
      .trim();

    let qty = 1;
    let label = strippedPriceSegment;

    const leadingQty = strippedPriceSegment.match(/^(\d+(?:[.,]\d+)?)\s*[x*]?\s+(.+)$/i);
    const trailingQty = strippedPriceSegment.match(/^(.+?)\s*[x*]\s*(\d+(?:[.,]\d+)?)$/i);

    if (leadingQty) {
      qty = Math.max(0.1, parseFloat(leadingQty[1].replace(',', '.')));
      label = leadingQty[2].trim();
    } else if (trailingQty) {
      label = trailingQty[1].trim();
      qty = Math.max(0.1, parseFloat(trailingQty[2].replace(',', '.')));
    }

    const { unit: extractedUnit, strippedLabel } = extractPackagingUnit(label);
    const matched =
      findBestProduct(strippedLabel, products, extractedUnit) ||
      findBestProduct(label, products, extractedUnit);

    if (matched) {
      const pricing = resolveUnitPricing(matched, extractedUnit);
      items.push({
        product: matched,
        matchedName: matched.name,
        quantity: qty,
        unitPrice: pricing.unitPrice,
        costPrice: pricing.costPrice,
        unit: pricing.unit,
        stockFactor: pricing.stockFactor,
      });
    } else {
      unregisteredSegments.push(segment);
    }
  }

  return {
    items,
    unregisteredSegments,
    deliveryRequested,
    source: 'local',
  };
}

export async function parseOrderWithAI(
  transcript: string,
  products: Product[]
): Promise<ParsedOrderResult> {
  if (products.length === 0) {
    return parseOrderLocally(transcript, products);
  }

  const response = await fetch('/api/parse-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      transcript,
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        unitPrice: p.unitPrice,
        unit: p.unit,
        unitVariants: p.unitVariants ?? [],
        aliases: p.aliases,
      })),
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || 'Erreur de connexion au service vocal IA.');
  }

  const data = (await response.json()) as {
    items?: Array<{
      productId?: string;
      matchedName: string;
      quantity: number;
      unit?: string;
    }>;
    unregisteredNames?: string[];
    customerName?: string;
    deliveryRequested?: boolean;
    deliveryAddress?: string;
  };

  const items: ParsedOrderLine[] = [];
  const unregisteredSegments: string[] = [...(data.unregisteredNames ?? [])];

  for (const rawItem of data.items ?? []) {
    const matched = rawItem.productId
      ? products.find((p) => p.id === rawItem.productId)
      : findBestProduct(rawItem.matchedName, products, rawItem.unit);

    if (matched) {
      const pricing = resolveUnitPricing(matched, rawItem.unit);
      items.push({
        product: matched,
        matchedName: matched.name,
        quantity: Math.max(0.1, rawItem.quantity || 1),
        unitPrice: pricing.unitPrice,
        costPrice: pricing.costPrice,
        unit: pricing.unit,
        stockFactor: pricing.stockFactor,
      });
    } else if (rawItem.matchedName) {
      unregisteredSegments.push(
        `${rawItem.quantity || 1} ${rawItem.unit || ''} ${rawItem.matchedName}`.trim()
      );
    }
  }

  return {
    items,
    unregisteredSegments,
    customerName: data.customerName,
    deliveryRequested: data.deliveryRequested,
    deliveryAddress: data.deliveryAddress,
    source: 'ai',
  };
}

export async function parseAudioOrderWithAI(
  audioBase64: string,
  mimeType: string,
  products: Product[]
): Promise<ParsedOrderResult & { transcript: string }> {
  const response = await fetch('/api/parse-audio-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64,
      mimeType,
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        unitPrice: p.unitPrice,
        unit: p.unit,
        unitVariants: p.unitVariants ?? [],
        aliases: p.aliases,
      })),
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || 'Impossible de transcrire la commande vocale.');
  }

  const data = (await response.json()) as {
    transcript?: string;
    items?: Array<{
      productId?: string;
      matchedName: string;
      quantity: number;
      unit?: string;
    }>;
    unregisteredNames?: string[];
    customerName?: string;
    deliveryRequested?: boolean;
    deliveryAddress?: string;
  };

  const transcript = (data.transcript || '').trim();
  const items: ParsedOrderLine[] = [];
  const unregisteredSegments: string[] = [...(data.unregisteredNames ?? [])];

  for (const rawItem of data.items ?? []) {
    const matched = rawItem.productId
      ? products.find((p) => p.id === rawItem.productId)
      : findBestProduct(rawItem.matchedName, products, rawItem.unit);

    if (matched) {
      const pricing = resolveUnitPricing(matched, rawItem.unit);
      items.push({
        product: matched,
        matchedName: matched.name,
        quantity: Math.max(0.1, rawItem.quantity || 1),
        unitPrice: pricing.unitPrice,
        costPrice: pricing.costPrice,
        unit: pricing.unit,
        stockFactor: pricing.stockFactor,
      });
    } else if (rawItem.matchedName) {
      unregisteredSegments.push(
        `${rawItem.quantity || 1} ${rawItem.unit || ''} ${rawItem.matchedName}`.trim()
      );
    }
  }

  if (items.length === 0 && unregisteredSegments.length === 0 && transcript) {
    const localFallback = parseOrderLocally(transcript, products);
    return { ...localFallback, transcript };
  }

  return {
    transcript,
    items,
    unregisteredSegments,
    customerName: data.customerName,
    deliveryRequested: data.deliveryRequested,
    deliveryAddress: data.deliveryAddress,
    source: 'ai',
  };
}

/**
 * Local rapid parser for quick product registration by voice or text, e.g.:
 * "Jumbo Crevette 200 FC pièce stock 50, Riz Parfumé 35000 sac stock 10"
 */
export function parseCatalogProductsLocally(
  rawInput: string,
  defaultCategory: string
): DraftProductQuickAdd[] {
  const cleaned = replaceFrenchNumberWords(rawInput.trim());
  const segments = cleaned
    .split(/\s*(?:,|;|\n|\+|(?:\bet\b|\bpuis\b))\s*/i)
    .map(stripOrdinalPrefix)
    .filter(Boolean);

  const drafts: DraftProductQuickAdd[] = [];

  for (const seg of segments) {
    let working = seg;
    let stock = 20;
    const stockMatch = working.match(/\b(?:stock|qte|quantite)\s*(?:de|:)?\s*(\d+(?:[.,]\d+)?)/i);
    if (stockMatch) {
      stock = Math.max(0, parseFloat(stockMatch[1].replace(',', '.')));
      working = working.replace(stockMatch[0], ' ').trim();
    }

    let unit = 'pièce';
    const unitTokens = working.split(/\s+/);
    for (let i = unitTokens.length - 1; i >= 0; i--) {
      const norm = normalizeText(unitTokens[i]);
      if (norm in KNOWN_UNITS_SYNONYMS) {
        unit = KNOWN_UNITS_SYNONYMS[norm];
        unitTokens.splice(i, 1);
        working = unitTokens.join(' ').trim();
        break;
      }
    }

    let unitPrice = 0;
    const priceMatch = working.match(
      /(?:\b(?:a|à|prix)\b\s*)?(\d+(?:[.,]\d+)?)\s*(?:fcfa|cdf|francs?|fc|f|€|eur|usd|\$)?$/i
    );
    if (priceMatch) {
      unitPrice = Math.max(0, parseFloat(priceMatch[1].replace(',', '.')));
      working = working.slice(0, priceMatch.index).replace(/\b(?:a|à|prix)\s*$/i, '').trim();
    }

    const name = working
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^\w/, (c) => c.toUpperCase());

    if (name.length >= 2) {
      drafts.push({
        name,
        unitPrice,
        costPrice: unitPrice > 0 ? Math.round(unitPrice * 0.75) : 0,
        unit,
        stock,
        category: defaultCategory || 'Général',
      });
    }
  }

  return drafts;
}

export async function parseCatalogProductsWithAI(
  transcript: string,
  defaultCategory: string
): Promise<DraftProductQuickAdd[]> {
  const response = await fetch('/api/parse-catalog-products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript, defaultCategory }),
  });
  if (!response.ok) {
    throw new Error('Service IA indisponible.');
  }
  const data = (await response.json()) as {
    products?: Array<{
      name: string;
      unitPrice?: number;
      costPrice?: number;
      unit?: string;
      stock?: number;
      category?: string;
    }>;
  };
  return (data.products ?? [])
    .filter((p) => p.name && p.name.trim())
    .map((p) => ({
      name: p.name.trim(),
      unitPrice: Math.max(0, Number(p.unitPrice) || 0),
      costPrice: Math.max(
        0,
        Number(p.costPrice) || Math.round((Number(p.unitPrice) || 0) * 0.75)
      ),
      unit: p.unit?.trim() || 'pièce',
      stock: Math.max(0, Number(p.stock) ?? 20),
      category: p.category?.trim() || defaultCategory || 'Général',
    }));
}

export async function parseAudioCatalogProductsWithAI(
  audioBase64: string,
  mimeType: string,
  defaultCategory: string
): Promise<{ transcript: string; products: DraftProductQuickAdd[] }> {
  const response = await fetch('/api/parse-audio-catalog-products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audioBase64, mimeType, defaultCategory }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || 'Transcription produit impossible.');
  }
  const data = (await response.json()) as {
    transcript?: string;
    products?: Array<{
      name: string;
      unitPrice?: number;
      costPrice?: number;
      unit?: string;
      stock?: number;
      category?: string;
    }>;
  };
  const products = (data.products ?? [])
    .filter((p) => p.name && p.name.trim())
    .map((p) => ({
      name: p.name.trim(),
      unitPrice: Math.max(0, Number(p.unitPrice) || 0),
      costPrice: Math.max(
        0,
        Number(p.costPrice) || Math.round((Number(p.unitPrice) || 0) * 0.75)
      ),
      unit: p.unit?.trim() || 'pièce',
      stock: Math.max(0, Number(p.stock) ?? 20),
      category: p.category?.trim() || defaultCategory || 'Général',
    }));
  return { transcript: (data.transcript || '').trim(), products };
}
