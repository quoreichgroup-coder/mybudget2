import {
  CategoryConfig,
  CategoryId,
  PaymentMethod,
  RecurringRule,
  Transaction,
  TransactionType,
} from '../types';
import { toISODate } from '../i18n';

export const LOCAL_AI_MODEL_KEY = 'mybudget_local_ai_model_v1';
export const LOCAL_AI_SCHEMA = 'mybudget-local-ai/v1';

export interface CategoryStats {
  count: number;
  mean: number;
  stdDev: number;
  max: number;
}

export interface LocalAIModel {
  schema: string;
  modelName: string;
  trainedAt: string;
  trainedSamples: number;
  vocabularySize: number;
  categories: Record<
    string,
    {
      type: TransactionType;
      docCount: number;
      tokenTotal: number;
      tokens: Record<string, number>;
    }
  >;
  wallets: Record<
    PaymentMethod,
    {
      docCount: number;
      tokenTotal: number;
      tokens: Record<string, number>;
    }
  >;
  categoryStats: Record<string, CategoryStats>;
}

export interface AIPrediction {
  category: CategoryId;
  type: TransactionType;
  paymentMethod: PaymentMethod;
  confidence: number; // 0..1
  walletConfidence: number; // 0..1
  alternatives: { category: CategoryId; confidence: number }[];
  matchedUserHistory: boolean;
}

export interface ParsedNaturalEntry {
  raw: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: CategoryId;
  paymentMethod: PaymentMethod;
  date: string;
  confidence: number;
}

export interface MonthlyForecast {
  monthYear: string;
  daysElapsed: number;
  daysInMonth: number;
  daysRemaining: number;
  currentExpense: number;
  currentIncome: number;
  dailyBurnRate: number;
  upcomingRecurringExpenses: number;
  upcomingRecurringIncome: number;
  projectedMonthExpense: number;
  projectedMonthIncome: number;
  projectedNet: number;
  safeDailyBudget: number | null;
  status: 'on_track' | 'caution' | 'at_risk';
}

export interface DetectedAnomaly {
  transaction: Transaction;
  mean: number;
  ratio: number; // e.g. 2.4x average
  zScore: number;
}

const STOPWORDS = new Set([
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'un',
  'une',
  'et',
  'en',
  'au',
  'aux',
  'pour',
  'par',
  'sur',
  'avec',
  'mon',
  'ma',
  'mes',
  'the',
  'a',
  'an',
  'of',
  'to',
  'for',
  'in',
  'on',
  'at',
  'with',
  'fcfa',
  'cfa',
  'xof',
  'xaf',
  'fr',
  'f',
]);

// Bilingual FR/EN + West African FCFA seed corpus so the model works on day 1
const SEED_CATEGORY_DOCS: { category: CategoryId; type: TransactionType; text: string }[] = [
  {
    category: 'food',
    type: 'expense',
    text: 'courses supermarche auchan carrefour casino marche restaurant dejeuner diner petit dejeuner cafe boulangerie pain viande poisson riz legumes fruits eau boisson fast food burger pizza dibiterie maquis thieboudienne garba alloco groceries supermarket food lunch dinner breakfast coffee bakery',
  },
  {
    category: 'transport',
    type: 'expense',
    text: 'taxi yango uber heetch moto zem carburant essence gasoil station total shell ola bus brt ter transport billet train avion voyage peage parking entretien vidange pneu fuel gas ride commute flight',
  },
  {
    category: 'housing',
    type: 'expense',
    text: 'loyer appartement maison studio electricite senelec cie edg sbee eau sodeci sen eau facture internet wifi fibre orange box canal plus gaz butane menage meuble loyer mensuel rent electricity water bill internet utilities',
  },
  {
    category: 'health',
    type: 'expense',
    text: 'pharmacie medicament hopital clinique medecin docteur dentiste analyse laboratoire consultation mutuelle assurance sante lunettes opticien pharmacy medicine hospital doctor clinic health insurance',
  },
  {
    category: 'education',
    type: 'expense',
    text: 'ecole universite scolarite formation cours livre cahier fournitures inscription examen diplome udemy coursera tutorat school tuition university books courses training',
  },
  {
    category: 'leisure',
    type: 'expense',
    text: 'cinema netflix spotify sortie concert sport gym salle musculation voyage vacances hotel plage cadeau shopping vetements chaussures coiffeur salon netflix gaming loisirs movie entertainment gym clothes vacation',
  },
  {
    category: 'other_expense',
    type: 'expense',
    text: 'tontine famille aide transfert frais bancaire timbre impots taxe abonnement credit telephone forfait appel data divers autre family support bank fee airtime topup misc',
  },
  {
    category: 'salary',
    type: 'income',
    text: 'salaire paie mensuel virement employeur prime bonus 13e mois salaire net salary paycheck payroll wage bonus',
  },
  {
    category: 'freelance',
    type: 'income',
    text: 'freelance mission prestation client facture honoraire conseil design developpement projet acompte solde consulting contract invoice client payment',
  },
  {
    category: 'business',
    type: 'income',
    text: 'vente boutique commerce chiffre affaires recette magasin commande livraison benefice dividende business sales revenue shop order profit',
  },
  {
    category: 'gift',
    type: 'income',
    text: 'cadeau don remboursement tontine gain prix bourse allocation famille gift refund grant allowance',
  },
  {
    category: 'other_income',
    type: 'income',
    text: 'revenu loyer percu interet cashback vente occasion divers entree income interest cashback',
  },
];

const SEED_WALLET_DOCS: { wallet: PaymentMethod; text: string }[] = [
  {
    wallet: 'mobile_money',
    text: 'wave orange money om mtn momo moov flooz free money mixx yas mobile money transfert mobile forfait credit data yango',
  },
  {
    wallet: 'cash',
    text: 'especes liquide cash main propre marche boulangerie taxi moto dibiterie maquis garba pourboire',
  },
  {
    wallet: 'card',
    text: 'carte visa mastercard cb tpe auchan carrefour netflix spotify amazon en ligne online abonnement hotel avion',
  },
  {
    wallet: 'transfer',
    text: 'virement banque bancaire compte salaire loyer facture entreprise client cheque bank transfer wire',
  },
];

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(input: string): string[] {
  const clean = normalizeText(input);
  if (!clean) return [];
  const words = clean
    .split(' ')
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w));

  const tokens: string[] = [...words];
  // Add bigrams for multi-word financial terms ("orange money", "frais scolarite")
  for (let i = 0; i < words.length - 1; i++) {
    tokens.push(`${words[i]}_${words[i + 1]}`);
  }
  return tokens;
}

export function trainLocalModel(
  transactions: Transaction[],
  customCategories: CategoryConfig[] = []
): LocalAIModel {
  const categories: LocalAIModel['categories'] = {};
  const wallets: LocalAIModel['wallets'] = {
    mobile_money: { docCount: 0, tokenTotal: 0, tokens: {} },
    cash: { docCount: 0, tokenTotal: 0, tokens: {} },
    card: { docCount: 0, tokenTotal: 0, tokens: {} },
    transfer: { docCount: 0, tokenTotal: 0, tokens: {} },
  };
  const vocab = new Set<string>();

  const ensureCategory = (id: string, type: TransactionType) => {
    if (!categories[id]) {
      categories[id] = { type, docCount: 0, tokenTotal: 0, tokens: {} };
    }
    return categories[id];
  };

  // 1. Add seed bilingual lexicon (weight = 1)
  for (const seed of SEED_CATEGORY_DOCS) {
    const bucket = ensureCategory(seed.category, seed.type);
    bucket.docCount += 1;
    const toks = tokenize(seed.text);
    for (const tok of toks) {
      bucket.tokens[tok] = (bucket.tokens[tok] || 0) + 1;
      bucket.tokenTotal += 1;
      vocab.add(tok);
    }
  }

  for (const seed of SEED_WALLET_DOCS) {
    const bucket = wallets[seed.wallet];
    bucket.docCount += 1;
    const toks = tokenize(seed.text);
    for (const tok of toks) {
      bucket.tokens[tok] = (bucket.tokens[tok] || 0) + 1;
      bucket.tokenTotal += 1;
      vocab.add(tok);
    }
  }

  // 2. Seed custom category labels (weight = 2)
  for (const cat of customCategories) {
    const bucket = ensureCategory(cat.id, cat.type);
    bucket.docCount += 1;
    const toks = tokenize(`${cat.labelFr} ${cat.labelEn}`);
    for (const tok of toks) {
      bucket.tokens[tok] = (bucket.tokens[tok] || 0) + 2;
      bucket.tokenTotal += 2;
      vocab.add(tok);
    }
  }

  // 3. Train on user's real transactions (weight = 3 so user habits dominate!)
  const amountsByCategory: Record<string, number[]> = {};
  for (const tx of transactions) {
    const bucket = ensureCategory(tx.category, tx.type);
    bucket.docCount += 3;
    const text = `${tx.title} ${tx.note || ''}`;
    const toks = tokenize(text);
    for (const tok of toks) {
      bucket.tokens[tok] = (bucket.tokens[tok] || 0) + 3;
      bucket.tokenTotal += 3;
      vocab.add(tok);
    }

    const wBucket = wallets[tx.paymentMethod];
    if (wBucket) {
      wBucket.docCount += 2;
      for (const tok of toks) {
        wBucket.tokens[tok] = (wBucket.tokens[tok] || 0) + 2;
        wBucket.tokenTotal += 2;
      }
    }

    if (tx.type === 'expense') {
      if (!amountsByCategory[tx.category]) amountsByCategory[tx.category] = [];
      amountsByCategory[tx.category].push(tx.amount);
    }
  }

  // 4. Compute statistical anomaly baselines per expense category
  const categoryStats: Record<string, CategoryStats> = {};
  for (const [catId, list] of Object.entries(amountsByCategory)) {
    const count = list.length;
    if (count === 0) continue;
    const mean = list.reduce((s, v) => s + v, 0) / count;
    const variance = list.reduce((s, v) => s + (v - mean) ** 2, 0) / count;
    const stdDev = Math.sqrt(variance);
    const max = Math.max(...list);
    categoryStats[catId] = {
      count,
      mean: Math.round(mean),
      stdDev: Math.round(stdDev),
      max,
    };
  }

  return {
    schema: LOCAL_AI_SCHEMA,
    modelName: 'MyBudget Personal Local AI',
    trainedAt: new Date().toISOString(),
    trainedSamples: transactions.length,
    vocabularySize: vocab.size,
    categories,
    wallets,
    categoryStats,
  };
}

export function predictWithLocalModel(
  model: LocalAIModel,
  text: string,
  filterType?: TransactionType
): AIPrediction | null {
  const tokens = tokenize(text);
  if (tokens.length === 0) return null;

  const entries = Object.entries(model.categories).filter(
    ([, data]) => !filterType || data.type === filterType
  );
  if (entries.length === 0) return null;

  const totalDocs = entries.reduce((sum, [, d]) => sum + d.docCount, 0) || 1;
  const V = Math.max(model.vocabularySize, 1);

  const scored: { category: CategoryId; type: TransactionType; logProb: number; hits: number }[] = [];

  for (const [catId, data] of entries) {
    let logProb = Math.log((data.docCount + 0.5) / (totalDocs + entries.length * 0.5));
    let hits = 0;
    for (const tok of tokens) {
      const count = data.tokens[tok] || 0;
      if (count > 0) hits += 1;
      // Laplace smoothing
      logProb += Math.log((count + 0.35) / (data.tokenTotal + 0.35 * V));
    }
    scored.push({ category: catId, type: data.type, logProb, hits });
  }

  scored.sort((a, b) => b.logProb - a.logProb);
  const best = scored[0];
  if (!best || best.hits === 0) return null;

  // Softmax normalization for confidence
  const maxLog = best.logProb;
  const exps = scored.map((s) => Math.exp(Math.max(-25, s.logProb - maxLog)));
  const sumExp = exps.reduce((a, b) => a + b, 0) || 1;

  const alternatives = scored.slice(0, 3).map((s, idx) => ({
    category: s.category,
    confidence: Math.round((exps[idx] / sumExp) * 100) / 100,
  }));

  // Predict wallet
  const walletEntries = Object.entries(model.wallets) as [
    PaymentMethod,
    LocalAIModel['wallets'][PaymentMethod],
  ][];
  const totalWalletDocs = walletEntries.reduce((s, [, d]) => s + d.docCount, 0) || 1;
  const walletScored = walletEntries.map(([wallet, data]) => {
    let lp = Math.log((data.docCount + 0.5) / (totalWalletDocs + 2));
    for (const tok of tokens) {
      const c = data.tokens[tok] || 0;
      lp += Math.log((c + 0.5) / (data.tokenTotal + 0.5 * V));
    }
    return { wallet, lp };
  });
  walletScored.sort((a, b) => b.lp - a.lp);
  const maxW = walletScored[0].lp;
  const wExps = walletScored.map((w) => Math.exp(Math.max(-25, w.lp - maxW)));
  const sumW = wExps.reduce((a, b) => a + b, 0) || 1;

  return {
    category: best.category,
    type: best.type,
    paymentMethod: walletScored[0].wallet,
    confidence: alternatives[0].confidence,
    walletConfidence: Math.round((wExps[0] / sumW) * 100) / 100,
    alternatives,
    matchedUserHistory: model.trainedSamples > 0,
  };
}

/**
 * Local Bilingual NLP Parser for 1-line natural transaction entry.
 * Examples:
 * - "3500 taxi wave hier"
 * - "15k courses auchan espèces"
 * - "Salaire 450 000 banque"
 */
export function parseNaturalEntry(raw: string, model: LocalAIModel): ParsedNaturalEntry | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Extract amount (supports "45 000", "45000", "15k", "2.5k", "1.2m")
  let amount = 0;
  let working = trimmed;

  const shorthandRegex = /\b(\d+(?:[.,]\d+)?)\s*([km])\b/i;
  const shorthandMatch = working.match(shorthandRegex);
  if (shorthandMatch) {
    const base = parseFloat(shorthandMatch[1].replace(',', '.'));
    const mult = shorthandMatch[2].toLowerCase() === 'm' ? 1_000_000 : 1_000;
    amount = Math.round(base * mult);
    working = working.replace(shorthandMatch[0], ' ');
  } else {
    // Match grouped or plain digits like "45 000" or "3500"
    const numRegex = /\b(\d{1,3}(?:[\s.,]\d{3})+|\d{2,9})\b/;
    const numMatch = working.match(numRegex);
    if (numMatch) {
      amount = Number(numMatch[1].replace(/[^\d]/g, '')) || 0;
      working = working.replace(numMatch[0], ' ');
    }
  }

  if (amount <= 0) return null;

  // 2. Detect relative date keywords
  const norm = normalizeText(working);
  const dateObj = new Date();
  if (/\b(avant hier|avant-hier)\b/.test(norm)) {
    dateObj.setDate(dateObj.getDate() - 2);
  } else if (/\b(hier|yesterday)\b/.test(norm)) {
    dateObj.setDate(dateObj.getDate() - 1);
  }
  const date = toISODate(dateObj);

  // Strip date & currency words from title candidate
  working = working
    .replace(/\b(fcfa|cfa|xof|xaf|francs?|avant[- ]hier|hier|aujourd['’]?hui|yesterday|today)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 3. Explicit wallet override keywords
  let explicitWallet: PaymentMethod | null = null;
  if (/\b(wave|orange\s*money|om|mtn|momo|moov|flooz|free\s*money|mobile\s*money)\b/.test(norm)) {
    explicitWallet = 'mobile_money';
  } else if (/\b(especes?|liquide|cash)\b/.test(norm)) {
    explicitWallet = 'cash';
  } else if (/\b(carte|visa|mastercard|cb|card)\b/.test(norm)) {
    explicitWallet = 'card';
  } else if (/\b(banque|virement|bank|transfer|cheque)\b/.test(norm)) {
    explicitWallet = 'transfer';
  }

  // 4. Explicit income hints
  let explicitType: TransactionType | undefined;
  if (/\b(recu|gagne|salaire|paie|prime|bonus|vente|client|freelance|remboursement|salary|income|paid)\b/.test(norm)) {
    explicitType = 'income';
  } else if (/\b(depense|achete|achat|paye|payer|spent|bought|paid for)\b/.test(norm)) {
    explicitType = 'expense';
  }

  // 5. Run local Naive Bayes classifier on full phrase
  const prediction = predictWithLocalModel(model, trimmed, explicitType);

  const type: TransactionType = explicitType ?? prediction?.type ?? 'expense';
  const category: CategoryId =
    prediction?.category ?? (type === 'income' ? 'other_income' : 'other_expense');
  const paymentMethod: PaymentMethod = explicitWallet ?? prediction?.paymentMethod ?? 'mobile_money';

  // Clean title nicely
  const cleanTitle = working
    .replace(/^[-+:,\s]+|[-+:,\s]+$/g, '')
    .trim();
  const finalTitle = cleanTitle
    ? cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1)
    : trimmed.slice(0, 48);

  return {
    raw: trimmed,
    title: finalTitle,
    amount,
    type,
    category,
    paymentMethod,
    date,
    confidence: prediction?.confidence ?? 0.55,
  };
}

/**
 * Local End-of-Month Cashflow Forecaster
 */
export function computeLocalForecast(
  transactions: Transaction[],
  recurringRules: RecurringRule[],
  monthlyExpenseLimit: number
): MonthlyForecast {
  const now = new Date();
  const year = now.getFullYear();
  const monthIdx = now.getMonth();
  const monthYear = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const daysElapsed = Math.max(1, now.getDate());
  const daysRemaining = Math.max(0, daysInMonth - daysElapsed);
  const todayStr = toISODate(now);
  const monthEndStr = `${monthYear}-${String(daysInMonth).padStart(2, '0')}`;

  const monthTx = transactions.filter((tx) => tx.date.startsWith(monthYear));
  const currentExpense = monthTx
    .filter((tx) => tx.type === 'expense')
    .reduce((s, tx) => s + tx.amount, 0);
  const currentIncome = monthTx
    .filter((tx) => tx.type === 'income')
    .reduce((s, tx) => s + tx.amount, 0);

  // Separate fixed recurring transactions already recorded from variable daily burn
  const variableExpenses = monthTx
    .filter((tx) => tx.type === 'expense' && !tx.recurringId)
    .reduce((s, tx) => s + tx.amount, 0);
  const dailyBurnRate = Math.round(variableExpenses / daysElapsed);

  // Upcoming active recurring rules scheduled between today and end of month
  let upcomingRecurringExpenses = 0;
  let upcomingRecurringIncome = 0;
  for (const r of recurringRules) {
    if (!r.active) continue;
    if (r.nextDueDate >= todayStr && r.nextDueDate <= monthEndStr) {
      if (r.type === 'expense') upcomingRecurringExpenses += r.amount;
      else upcomingRecurringIncome += r.amount;
    }
  }

  const projectedMonthExpense = Math.round(
    currentExpense + dailyBurnRate * daysRemaining + upcomingRecurringExpenses
  );
  const projectedMonthIncome = Math.round(currentIncome + upcomingRecurringIncome);
  const projectedNet = projectedMonthIncome - projectedMonthExpense;

  const cap = monthlyExpenseLimit > 0 ? monthlyExpenseLimit : projectedMonthIncome;
  let safeDailyBudget: number | null = null;
  if (cap > 0 && daysRemaining > 0) {
    const remainingRoom = cap - currentExpense - upcomingRecurringExpenses;
    safeDailyBudget = Math.max(0, Math.floor(remainingRoom / daysRemaining));
  }

  let status: MonthlyForecast['status'] = 'on_track';
  if (
    (monthlyExpenseLimit > 0 && projectedMonthExpense > monthlyExpenseLimit) ||
    (projectedMonthIncome > 0 && projectedMonthExpense > projectedMonthIncome)
  ) {
    status = 'at_risk';
  } else if (
    (monthlyExpenseLimit > 0 && projectedMonthExpense > monthlyExpenseLimit * 0.85) ||
    (projectedMonthIncome > 0 && projectedMonthExpense > projectedMonthIncome * 0.85)
  ) {
    status = 'caution';
  }

  return {
    monthYear,
    daysElapsed,
    daysInMonth,
    daysRemaining,
    currentExpense,
    currentIncome,
    dailyBurnRate,
    upcomingRecurringExpenses,
    upcomingRecurringIncome,
    projectedMonthExpense,
    projectedMonthIncome,
    projectedNet,
    safeDailyBudget,
    status,
  };
}

/**
 * Local Z-Score Anomaly Detector on expense transactions
 */
export function detectLocalAnomalies(
  transactions: Transaction[],
  model: LocalAIModel,
  monthFilter?: string
): DetectedAnomaly[] {
  const pool = monthFilter
    ? transactions.filter((tx) => tx.type === 'expense' && tx.date.startsWith(monthFilter))
    : transactions.filter((tx) => tx.type === 'expense');

  const anomalies: DetectedAnomaly[] = [];
  for (const tx of pool) {
    const stats = model.categoryStats[tx.category];
    if (!stats || stats.count < 3 || stats.mean <= 0) continue;

    const effectiveStd = Math.max(stats.stdDev, stats.mean * 0.25);
    const zScore = (tx.amount - stats.mean) / effectiveStd;
    const ratio = tx.amount / stats.mean;

    if (zScore >= 1.65 && ratio >= 1.6 && tx.amount >= 5000) {
      anomalies.push({
        transaction: tx,
        mean: stats.mean,
        ratio: Math.round(ratio * 10) / 10,
        zScore: Math.round(zScore * 10) / 10,
      });
    }
  }

  return anomalies.sort((a, b) => b.zScore - a.zScore).slice(0, 4);
}

// ---------- Persistence & Multi-Format Portable Export ----------

export function saveLocalAIModel(model: LocalAIModel): void {
  try {
    window.localStorage.setItem(LOCAL_AI_MODEL_KEY, JSON.stringify(model));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSavedLocalAIModel(): LocalAIModel | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_AI_MODEL_KEY);
    if (!raw) return null;
    return parseImportedModelJSON(raw);
  } catch {
    return null;
  }
}

export function parseImportedModelJSON(raw: string): LocalAIModel | null {
  try {
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.schema !== LOCAL_AI_SCHEMA ||
      !parsed.categories ||
      !parsed.wallets
    ) {
      return null;
    }
    return parsed as LocalAIModel;
  } catch {
    return null;
  }
}

function downloadTextFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportModelAsJSON(model: LocalAIModel): void {
  downloadTextFile(
    JSON.stringify(model, null, 2),
    `mybudget-ai-model-${toISODate(new Date())}.json`,
    'application/json'
  );
}

/**
 * Exports a self-contained, zero-dependency JavaScript ES Module (.js)
 * that embeds the user's trained weights and runs in any browser, Node.js, Deno, or Bun project.
 */
export function exportModelAsStandaloneJS(model: LocalAIModel): void {
  const serialized = JSON.stringify(model);
  const code = `/**
 * MyBudget Portable Local AI Model (Zero-Dependency ES Module)
 * Trained at: ${model.trainedAt}
 * Samples: ${model.trainedSamples} | Vocabulary: ${model.vocabularySize} tokens
 *
 * Usage (Node.js / Browser / Deno / Bun):
 *   import { predictTransaction, detectAnomaly } from './mybudget-ai-standalone.js';
 *   console.log(predictTransaction('Yango Plateau 3500 Wave'));
 *   console.log(detectAnomaly('food', 85000));
 */

export const MODEL = ${serialized};

const STOPWORDS = new Set(${JSON.stringify(Array.from(STOPWORDS))});

export function tokenize(input) {
  const clean = String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/[^a-z0-9\\s]/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim();
  if (!clean) return [];
  const words = clean.split(' ').filter((w) => w.length >= 2 && !STOPWORDS.has(w) && !/^\\d+$/.test(w));
  const tokens = [...words];
  for (let i = 0; i < words.length - 1; i++) tokens.push(words[i] + '_' + words[i + 1]);
  return tokens;
}

export function predictTransaction(text, filterType) {
  const tokens = tokenize(text);
  if (tokens.length === 0) return null;
  const entries = Object.entries(MODEL.categories).filter(([, d]) => !filterType || d.type === filterType);
  const totalDocs = entries.reduce((s, [, d]) => s + d.docCount, 0) || 1;
  const V = Math.max(MODEL.vocabularySize, 1);

  const scored = entries.map(([category, data]) => {
    let logProb = Math.log((data.docCount + 0.5) / (totalDocs + entries.length * 0.5));
    let hits = 0;
    for (const tok of tokens) {
      const c = data.tokens[tok] || 0;
      if (c > 0) hits++;
      logProb += Math.log((c + 0.35) / (data.tokenTotal + 0.35 * V));
    }
    return { category, type: data.type, logProb, hits };
  });

  scored.sort((a, b) => b.logProb - a.logProb);
  if (!scored[0] || scored[0].hits === 0) return null;

  const maxLog = scored[0].logProb;
  const exps = scored.map((s) => Math.exp(Math.max(-25, s.logProb - maxLog)));
  const sumExp = exps.reduce((a, b) => a + b, 0) || 1;

  const walletEntries = Object.entries(MODEL.wallets);
  const totalW = walletEntries.reduce((s, [, d]) => s + d.docCount, 0) || 1;
  const wScored = walletEntries.map(([wallet, data]) => {
    let lp = Math.log((data.docCount + 0.5) / (totalW + 2));
    for (const tok of tokens) {
      const c = data.tokens[tok] || 0;
      lp += Math.log((c + 0.5) / (data.tokenTotal + 0.5 * V));
    }
    return { wallet, lp };
  });
  wScored.sort((a, b) => b.lp - a.lp);

  return {
    category: scored[0].category,
    type: scored[0].type,
    paymentMethod: wScored[0].wallet,
    confidence: Math.round((exps[0] / sumExp) * 100) / 100,
    top3: scored.slice(0, 3).map((s, i) => ({
      category: s.category,
      confidence: Math.round((exps[i] / sumExp) * 100) / 100,
    })),
  };
}

export function detectAnomaly(category, amount) {
  const stats = MODEL.categoryStats[category];
  if (!stats || stats.count < 3 || stats.mean <= 0) {
    return { isAnomaly: false, reason: 'insufficient_history' };
  }
  const effectiveStd = Math.max(stats.stdDev, stats.mean * 0.25);
  const zScore = (amount - stats.mean) / effectiveStd;
  const ratio = amount / stats.mean;
  return {
    isAnomaly: zScore >= 1.65 && ratio >= 1.6 && amount >= 5000,
    mean: stats.mean,
    ratio: Math.round(ratio * 10) / 10,
    zScore: Math.round(zScore * 10) / 10,
  };
}
`;
  downloadTextFile(
    code,
    `mybudget-ai-standalone-${toISODate(new Date())}.js`,
    'text/javascript;charset=utf-8'
  );
}

/**
 * Exports a self-contained, zero-dependency Python 3 module (.py)
 * with the exact same trained weights embedded inside.
 */
export function exportModelAsStandalonePython(model: LocalAIModel): void {
  const serializedJson = JSON.stringify(model);
  const pyCode = `"""
MyBudget Portable Local AI Model (Zero-Dependency Python 3 Module)
Trained at: ${model.trainedAt}
Samples: ${model.trainedSamples} | Vocabulary: ${model.vocabularySize} tokens

Usage:
    from mybudget_ai_standalone import predict_transaction, detect_anomaly
    print(predict_transaction("Yango Plateau 3500 Wave"))
    print(detect_anomaly("food", 85000))
"""

import json
import math
import re
import unicodedata

MODEL = json.loads(r'''${serializedJson.replace(/'''/g, "\\'\\'\\'")}''')

STOPWORDS = set(${JSON.stringify(Array.from(STOPWORDS))})


def tokenize(text: str):
    clean = unicodedata.normalize("NFD", str(text or "").lower())
    clean = "".join(ch for ch in clean if unicodedata.category(ch) != "Mn")
    clean = re.sub(r"[^a-z0-9\\s]", " ", clean)
    clean = re.sub(r"\\s+", " ", clean).strip()
    if not clean:
        return []
    words = [w for w in clean.split(" ") if len(w) >= 2 and w not in STOPWORDS and not w.isdigit()]
    tokens = list(words)
    for i in range(len(words) - 1):
        tokens.append(f"{words[i]}_{words[i + 1]}")
    return tokens


def predict_transaction(text: str, filter_type: str = None):
    tokens = tokenize(text)
    if not tokens:
        return None
    entries = [
        (cid, data)
        for cid, data in MODEL["categories"].items()
        if not filter_type or data["type"] == filter_type
    ]
    if not entries:
        return None
    total_docs = sum(d["docCount"] for _, d in entries) or 1
    vocab = max(MODEL.get("vocabularySize", 1), 1)

    scored = []
    for cid, data in entries:
        lp = math.log((data["docCount"] + 0.5) / (total_docs + len(entries) * 0.5))
        hits = 0
        for tok in tokens:
            c = data["tokens"].get(tok, 0)
            if c > 0:
                hits += 1
            lp += math.log((c + 0.35) / (data["tokenTotal"] + 0.35 * vocab))
        scored.append((cid, data["type"], lp, hits))

    scored.sort(key=lambda x: x[2], reverse=True)
    if scored[0][3] == 0:
        return None

    max_lp = scored[0][2]
    exps = [math.exp(max(-25.0, s[2] - max_lp)) for s in scored]
    sum_exp = sum(exps) or 1.0

    w_entries = list(MODEL["wallets"].items())
    total_w = sum(d["docCount"] for _, d in w_entries) or 1
    w_scored = []
    for wid, data in w_entries:
        lp = math.log((data["docCount"] + 0.5) / (total_w + 2.0))
        for tok in tokens:
            c = data["tokens"].get(tok, 0)
            lp += math.log((c + 0.5) / (data["tokenTotal"] + 0.5 * vocab))
        w_scored.append((wid, lp))
    w_scored.sort(key=lambda x: x[1], reverse=True)

    return {
        "category": scored[0][0],
        "type": scored[0][1],
        "paymentMethod": w_scored[0][0],
        "confidence": round(exps[0] / sum_exp, 2),
        "top3": [
            {"category": scored[i][0], "confidence": round(exps[i] / sum_exp, 2)}
            for i in range(min(3, len(scored)))
        ],
    }


def detect_anomaly(category: str, amount: float):
    stats = MODEL.get("categoryStats", {}).get(category)
    if not stats or stats["count"] < 3 or stats["mean"] <= 0:
        return {"isAnomaly": False, "reason": "insufficient_history"}
    effective_std = max(stats["stdDev"], stats["mean"] * 0.25)
    z_score = (amount - stats["mean"]) / effective_std
    ratio = amount / stats["mean"]
    return {
        "isAnomaly": z_score >= 1.65 and ratio >= 1.6 and amount >= 5000,
        "mean": stats["mean"],
        "ratio": round(ratio, 1),
        "zScore": round(z_score, 1),
    }


if __name__ == "__main__":
    print(predict_transaction("Yango Plateau 3500 Wave"))
`;
  downloadTextFile(
    pyCode,
    `mybudget_ai_standalone_${toISODate(new Date())}.py`,
    'text/x-python;charset=utf-8'
  );
}

// ---------- Mobile Money SMS & Bank CSV Local AI Importers ----------

export interface SmartImportDraft {
  id: string;
  type: TransactionType;
  amount: number;
  title: string;
  category: CategoryId;
  paymentMethod: PaymentMethod;
  date: string;
  note?: string;
  source: 'sms' | 'csv';
}

function extractIsoDateFromText(text: string): string {
  const today = toISODate(new Date());
  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  const dmyMatch = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2}|\d{2})\b/);
  if (dmyMatch) {
    const [, d, m, yRaw] = dmyMatch;
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    const mNum = Number(m);
    const dNum = Number(d);
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }
  return today;
}

/**
 * Parses one or multiple Mobile Money confirmation SMS messages
 * (Wave, Orange Money, MTN MoMo, Moov/Flooz, Free Money / Mixx / Yas) 100% locally.
 */
export function parseMobileMoneySms(rawText: string, model: LocalAIModel): SmartImportDraft[] {
  const blocks = rawText
    .split(/\n{2,}|(?=(?:Vous avez|Transfert|Paiement|Retrait|Dépôt|Depot|Wave|Orange Money|MTN|Moov|You (?:sent|received|paid)))/gi)
    .map((b) => b.trim())
    .filter((b) => b.length >= 8);

  const results: SmartImportDraft[] = [];

  blocks.forEach((block, index) => {
    const norm = normalizeText(block);

    // 1. Extract main transaction amount (ignore "solde: ..." / "balance: ..." / "frais: ...")
    const cleanedForAmount = block.replace(
      /(?:nouveau\s+solde|solde|balance|frais|fees?)\s*[:de]*\s*\d[\d\s.,]*\s*(?:f\s*cfa|fcfa|xof|xaf|f\b)?/gi,
      ' '
    );

    const amountPatterns = [
      /(\d{1,3}(?:[\s.,]\d{3})+|\d{2,9})\s*(?:f\s*cfa|fcfa|cfa|xof|xaf|francs?|f\b)/i,
      /(?:de|of|montant|amount|envoye|envoyé|recu|reçu|paye|payé|retrait|depot|dépôt)\s*[:]*\s*(\d{1,3}(?:[\s.,]\d{3})+|\d{2,9})/i,
    ];

    let amount = 0;
    for (const pat of amountPatterns) {
      const m = cleanedForAmount.match(pat);
      if (m && m[1]) {
        const val = Number(m[1].replace(/[^\d]/g, '')) || 0;
        if (val > 0) {
          amount = val;
          break;
        }
      }
    }
    if (amount <= 0) return;

    // 2. Detect income vs expense
    const isIncome =
      /\b(recu|reçu|depot|dépôt|credite|crédité|received|deposit|credited|encaisse|encaissé)\b/.test(
        norm
      ) && !/\b(envoye|envoyé|paye|payé|paiement|retrait|sent|paid|withdrawn|debite|débité)\b/.test(norm);

    const type: TransactionType = isIncome ? 'income' : 'expense';

    // 3. Detect operator & counterparty / merchant
    let operator = 'Mobile Money';
    if (/\bwave\b/.test(norm)) operator = 'Wave';
    else if (/\b(orange money|om)\b/.test(norm)) operator = 'Orange Money';
    else if (/\b(mtn|momo)\b/.test(norm)) operator = 'MTN MoMo';
    else if (/\b(moov|flooz)\b/.test(norm)) operator = 'Moov Money';
    else if (/\b(free money|mixx|yas)\b/.test(norm)) operator = 'Mixx / Yas';

    const counterpartyMatch = block.match(
      /(?:à|a|chez|vers|pour|de|from|to)\s+([A-ZÀ-ÿ0-9][A-Za-zÀ-ÿ0-9\s.'&-]{2,36}?)(?=\s*(?:\(|le\s+\d|au\s+\d|ref|id|frais|solde|nouveau|\.|\n|,|$))/i
    );
    const counterparty = counterpartyMatch?.[1]?.trim();

    let title = '';
    if (counterparty) {
      title = `${isIncome ? 'Reçu' : 'Paiement'} ${counterparty}`;
    } else if (/\bretrait\b/.test(norm)) {
      title = `Retrait ${operator}`;
    } else if (/\b(depot|dépôt)\b/.test(norm)) {
      title = `Dépôt ${operator}`;
    } else {
      title = `${operator} (${isIncome ? 'Reçu' : 'Transfert'})`;
    }

    // 4. Date & AI category classification
    const date = extractIsoDateFromText(block);
    const prediction = predictWithLocalModel(model, `${title} ${block}`, type);
    const category: CategoryId =
      prediction?.category ?? (type === 'income' ? 'other_income' : 'other_expense');

    // Detect if it looks like a bank/card SMS instead of mobile money
    let paymentMethod: PaymentMethod = 'mobile_money';
    if (/\b(visa|mastercard|carte|tpe|cb)\b/.test(norm)) paymentMethod = 'card';
    else if (/\b(virement|banque|ecobank|sgbs|boa|uba|coris|bicis)\b/.test(norm)) {
      paymentMethod = 'transfer';
    }

    const refMatch = block.match(/(?:ref|id|tx|code)\s*[:#.]?\s*([A-Z0-9-]{4,24})/i);
    const note = refMatch ? `${operator} · Réf ${refMatch[1]}` : `${operator} SMS`;

    results.push({
      id: `sms-${Date.now()}-${index}`,
      type,
      amount,
      title: title.slice(0, 72),
      category,
      paymentMethod,
      date,
      note,
      source: 'sms',
    });
  });

  return results;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

/**
 * Parses exported MyBudget CSV or generic bank CSV files 100% locally and predicts categories.
 */
export function parseImportedCSV(csvText: string, model: LocalAIModel): SmartImportDraft[] {
  const clean = csvText.replace(/^\uFEFF/, '').trim();
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const firstLine = lines[0];
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const headers = splitCsvLine(firstLine, delimiter).map((h) => normalizeText(h));

  const findCol = (keywords: string[]) =>
    headers.findIndex((h) => keywords.some((kw) => h.includes(kw)));

  const dateCol = findCol(['date', 'jour', 'day']);
  const titleCol = findCol(['libelle', 'description', 'titre', 'title', 'label', 'motif', 'operation', 'merchant']);
  const amountCol = findCol(['montant', 'amount', 'somme', 'valeur', 'fcfa', 'debit']);
  const creditCol = findCol(['credit', 'entree', 'revenu']);
  const typeCol = findCol(['type', 'sens']);
  const walletCol = findCol(['portefeuille', 'wallet', 'compte', 'moyen', 'payment']);
  const noteCol = findCol(['note', 'commentaire', 'remarque', 'memo']);

  if (amountCol === -1 && creditCol === -1) return [];

  const drafts: SmartImportDraft[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    if (cols.length < 2) continue;

    const rawAmountStr = amountCol >= 0 ? cols[amountCol] || '' : '';
    const rawCreditStr = creditCol >= 0 && creditCol !== amountCol ? cols[creditCol] || '' : '';

    const parseNum = (s: string) => {
      const cleaned = s.replace(/\s+/g, '').replace(/,/g, '.').replace(/[^\d.-]/g, '');
      const n = parseFloat(cleaned);
      return Number.isFinite(n) ? n : 0;
    };

    let signedVal = parseNum(rawAmountStr);
    let type: TransactionType = signedVal >= 0 ? 'income' : 'expense';

    if (rawCreditStr && parseNum(rawCreditStr) > 0 && signedVal === 0) {
      signedVal = parseNum(rawCreditStr);
      type = 'income';
    } else if (typeCol >= 0) {
      const tNorm = normalizeText(cols[typeCol] || '');
      if (/(depense|expense|debit|sortie)/.test(tNorm)) type = 'expense';
      else if (/(revenu|income|credit|entree)/.test(tNorm)) type = 'income';
    } else if (signedVal > 0 && rawCreditStr !== '') {
      // Separate debit column is positive -> expense
      type = 'expense';
    }

    const amount = Math.round(Math.abs(signedVal));
    if (amount <= 0) continue;

    const title = (titleCol >= 0 ? cols[titleCol] : cols[1] || 'Transaction CSV').trim() || 'Transaction CSV';
    const date = dateCol >= 0 ? extractIsoDateFromText(cols[dateCol] || '') : toISODate(new Date());
    const note = noteCol >= 0 ? cols[noteCol]?.trim() || undefined : undefined;

    let paymentMethod: PaymentMethod = 'transfer';
    if (walletCol >= 0) {
      const wNorm = normalizeText(cols[walletCol] || '');
      if (/(wave|orange|mtn|moov|mobile)/.test(wNorm)) paymentMethod = 'mobile_money';
      else if (/(espece|cash|liquide)/.test(wNorm)) paymentMethod = 'cash';
      else if (/(carte|card|visa|mastercard)/.test(wNorm)) paymentMethod = 'card';
      else if (/(banque|virement|transfer|bank)/.test(wNorm)) paymentMethod = 'transfer';
    }

    const prediction = predictWithLocalModel(model, `${title} ${note || ''}`, type);
    const category: CategoryId =
      prediction?.category ?? (type === 'income' ? 'other_income' : 'other_expense');

    drafts.push({
      id: `csv-${Date.now()}-${i}`,
      type,
      amount,
      title: title.slice(0, 75),
      category,
      paymentMethod: walletCol >= 0 ? paymentMethod : prediction?.paymentMethod ?? 'transfer',
      date,
      note,
      source: 'csv',
    });
  }

  return drafts.slice(0, 200);
}

