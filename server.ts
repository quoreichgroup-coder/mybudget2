import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Server-side receipt scanning endpoint using Gemini 4 Hydrogen
  app.post('/api/scan-receipt', async (req, res) => {
    try {
      const { imageBase64, mimeType, categories, lang } = req.body ?? {};

      if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
        res.status(400).json({ error: 'Image manquante.' });
        return;
      }

      const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
      const safeMime =
        typeof mimeType === 'string' && allowedMimes.includes(mimeType)
          ? mimeType
          : 'image/jpeg';

      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
      if (cleanBase64.length > 9_000_000) {
        res.status(413).json({ error: 'Image trop volumineuse (max 6 Mo).' });
        return;
      }

      const categoryList = Array.isArray(categories)
        ? categories
            .filter(
              (c): c is { id: string; label: string; type: string } =>
                Boolean(c && typeof c.id === 'string' && typeof c.label === 'string')
            )
            .slice(0, 40)
        : [
            { id: 'food', label: 'Alimentation', type: 'expense' },
            { id: 'transport', label: 'Transport', type: 'expense' },
            { id: 'housing', label: 'Logement', type: 'expense' },
            { id: 'health', label: 'Santé', type: 'expense' },
            { id: 'education', label: 'Éducation', type: 'expense' },
            { id: 'leisure', label: 'Loisirs', type: 'expense' },
            { id: 'other_expense', label: 'Autres', type: 'expense' },
            { id: 'salary', label: 'Salaire', type: 'income' },
            { id: 'freelance', label: 'Freelance', type: 'income' },
            { id: 'business', label: 'Commerce', type: 'income' },
            { id: 'other_income', label: 'Autre revenu', type: 'income' },
          ];

      const todayIso = new Date().toISOString().slice(0, 10);
      const languageName = lang === 'en' ? 'English' : 'French';

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: safeMime,
                data: cleanBase64,
              },
            },
            {
              text:
                `Analyze this receipt, invoice, or mobile money confirmation screenshot for a personal budget app in FCFA (XOF/XAF). ` +
                `Extract the total integer amount in FCFA (if another currency is shown, still extract the integer numeric total), a concise merchant/description title in ${languageName} (max 50 chars), the transaction type ("expense" or "income"), the best matching category ID from this exact list: ${JSON.stringify(categoryList)}, ` +
                `the date in YYYY-MM-DD format (use ${todayIso} if no date is visible), the likely paymentMethod ("mobile_money", "cash", "card", or "transfer"), and a short optional note listing key items (max 90 chars).`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Short merchant or transaction description.' },
              amount: { type: Type.INTEGER, description: 'Total integer amount in FCFA.' },
              type: { type: Type.STRING, description: 'Either expense or income.' },
              category: { type: Type.STRING, description: 'One of the provided category IDs.' },
              date: { type: Type.STRING, description: 'YYYY-MM-DD date string.' },
              paymentMethod: {
                type: Type.STRING,
                description: 'One of mobile_money, cash, card, or transfer.',
              },
              note: { type: Type.STRING, description: 'Short item summary or reference.' },
            },
            required: ['title', 'amount', 'type', 'category', 'date', 'paymentMethod'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);

      const validCategoryIds = new Set(categoryList.map((c) => c.id));
      const safeType = parsed.type === 'income' ? 'income' : 'expense';
      const fallbackCat = safeType === 'income' ? 'other_income' : 'other_expense';
      const safeCategory = validCategoryIds.has(parsed.category) ? parsed.category : fallbackCat;
      const validMethods = new Set(['mobile_money', 'cash', 'card', 'transfer']);
      const safeMethod = validMethods.has(parsed.paymentMethod)
        ? parsed.paymentMethod
        : 'mobile_money';
      const safeDate =
        typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
          ? parsed.date
          : todayIso;
      const safeAmount = Math.max(0, Math.round(Number(parsed.amount) || 0));

      res.json({
        title: typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 80) : '',
        amount: safeAmount,
        type: safeType,
        category: safeCategory,
        date: safeDate,
        paymentMethod: safeMethod,
        note: typeof parsed.note === 'string' ? parsed.note.trim().slice(0, 140) : '',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      if (message === 'GEMINI_API_KEY_MISSING') {
        res.status(503).json({
          error:
            'Service de scan indisponible : clé API Gemini non configurée dans les paramètres.',
        });
        return;
      }
      console.error('Receipt scan error:', message);
      res.status(500).json({
        error: 'Impossible d’analyser ce reçu. Essayez avec une photo plus nette.',
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // Replace Vite's WebSocket transport with a clean no-op transport when WS/HMR is disabled
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code.replace(
          /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
          'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
        );
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MyBudget server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
