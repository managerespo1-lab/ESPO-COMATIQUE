import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { registerLicenseRoutes } from './serverLicense';
import { registerServeRelayRoutes } from './serverRelay';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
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

function stripDataUrlPrefix(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

interface CatalogSummaryProduct {
  id: string;
  name: string;
  unitPrice: number;
  unit: string;
  unitVariants?: Array<{
    unit: string;
    price: number;
    stockFactor: number;
  }>;
  aliases?: string[];
}

async function parseOrderTranscriptWithGemini(
  ai: GoogleGenAI,
  transcript: string,
  products: CatalogSummaryProduct[]
) {
  const catalogSummary = products.slice(0, 200).map((p) => ({
    id: p.id,
    name: p.name,
    unitPrice: p.unitPrice,
    unit: p.unit,
    unitVariants: p.unitVariants ?? [],
    aliases: p.aliases ?? [],
  }));

  const prompt = [
    'Tu es le moteur de facturation de précision pour ESPO COMATIQUE.',
    'Le vendeur dicte une liste complète de produits du 1er jusqu’au dernier, par exemple : "24 pièces jumbo crevette, 2 paquets jumbo, 6 cartons sardine, 5 sacs riz".',
    'RÈGLES STRICTES :',
    '1. Traite TOUTE la liste du 1er article jusqu’au dernier en conservant exactement leur ordre d’apparition.',
    '2. Distingue avec précision les variantes exactes de noms (exemple : "jumbo crevette" doit matcher le produit "Jumbo Crevette" s’il existe, tandis que "jumbo" seul doit matcher "Jumbo").',
    '3. Extrais la quantité exacte et le conditionnement / unité exact demandé (pièce, paquet, carton, sac, boîte, kilo, litre, bouteille, sachet, etc.). Corrige les fautes de dictée (ex: "pices" = "pièce").',
    '4. Associe UNIQUEMENT les produits présents dans le catalogue enregistré JSON ci-dessous (retourne leur productId exact).',
    '5. Si un produit cité n’existe PAS dans le catalogue enregistré, NE le mets PAS dans items : place-le dans unregisteredNames.',
    `Catalogue produits enregistrés JSON: ${JSON.stringify(catalogSummary)}`,
    `Liste dictée par le vendeur: "${transcript.trim()}"`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                productId: {
                  type: Type.STRING,
                  description: 'ID exact du produit enregistré dans le catalogue.',
                },
                matchedName: {
                  type: Type.STRING,
                  description: 'Nom exact du produit du catalogue.',
                },
                quantity: {
                  type: Type.NUMBER,
                  description: 'Quantité demandée (positif, défaut 1).',
                },
                unit: {
                  type: Type.STRING,
                  description: 'Conditionnement / unité cité (pièce, paquet, carton, sac, boîte, kilo, litre).',
                },
              },
              required: ['productId', 'matchedName', 'quantity'],
            },
          },
          unregisteredNames: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Liste des produits cités absents du catalogue.',
          },
          customerName: {
            type: Type.STRING,
            description: 'Nom du client mentionné dans la commande, si présent.',
          },
          deliveryRequested: {
            type: Type.BOOLEAN,
            description: 'Vrai si le vendeur mentionne une livraison.',
          },
          deliveryAddress: {
            type: Type.STRING,
            description: 'Adresse ou quartier de livraison si mentionné.',
          },
        },
        required: ['items'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  return JSON.parse(raw);
}

async function parseCatalogProductsTranscriptWithGemini(
  ai: GoogleGenAI,
  transcript: string,
  defaultCategory: string
) {
  const prompt = [
    'Tu es l’assistant d’enregistrement rapide de produits pour ESPO COMATIQUE.',
    'Le vendeur dicte ou écrit un ou plusieurs nouveaux produits à enregistrer rapidement dans son catalogue (la photo sera ajoutée plus tard si besoin).',
    'Exemple : "Jumbo crevette 200 FC pièce stock 50, Jumbo 2000 FC paquet stock 20, Riz parfumé 35000 FC sac".',
    'Extrais chaque produit dans l’ordre dicté avec son nom exact, prix unitaire, coût d’achat (si cité, sinon 75% du prix), unité/conditionnement et stock initial (défaut 20 si non cité).',
    `Catégorie par défaut : "${defaultCategory}"`,
    `Texte du vendeur : "${transcript.trim()}"`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          products: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                unitPrice: { type: Type.NUMBER },
                costPrice: { type: Type.NUMBER },
                unit: { type: Type.STRING },
                stock: { type: Type.NUMBER },
                category: { type: Type.STRING },
              },
              required: ['name'],
            },
          },
        },
        required: ['products'],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim());
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  registerServeRelayRoutes(app);
  registerLicenseRoutes(app);

  app.post('/api/parse-order', async (req, res) => {
    try {
      const { transcript, products } = req.body as {
        transcript?: string;
        products?: CatalogSummaryProduct[];
      };

      if (!transcript || typeof transcript !== 'string' || !transcript.trim()) {
        res.status(400).json({ error: 'Texte ou dictée vocale manquant.' });
        return;
      }

      const catalog = Array.isArray(products) ? products : [];
      if (catalog.length === 0) {
        res.json({
          items: [],
          unregisteredNames: [transcript.trim()],
        });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Service IA indisponible côté serveur. Le mode local hors-ligne reste actif.',
        });
        return;
      }

      const parsed = await parseOrderTranscriptWithGemini(ai, transcript, catalog);
      res.json(parsed);
    } catch (error) {
      console.error('Error in /api/parse-order:', error);
      res.status(500).json({
        error: 'Impossible d’analyser la commande via le serveur pour le moment.',
      });
    }
  });

  app.post('/api/parse-audio-order', async (req, res) => {
    try {
      const { audioBase64, mimeType, products } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        products?: CatalogSummaryProduct[];
      };

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'Enregistrement audio manquant.' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Transcription audio IA indisponible hors ligne.',
        });
        return;
      }

      const transcriptionRes = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || 'audio/webm',
                data: audioBase64,
              },
            },
            {
              text: 'Transcris fidèlement du premier au dernier article cette liste de commande commerciale en français (chiffres en chiffres, unités comme pièce, paquet, carton, sac, boîte, kilo, litre, et noms complets avec leurs variantes comme jumbo crevette). Retourne uniquement la transcription brute.',
            },
          ],
        },
      });

      const transcript = (transcriptionRes.text || '').trim();
      if (!transcript) {
        res.status(422).json({
          error: 'Aucune parole claire détectée dans l’enregistrement audio.',
        });
        return;
      }

      const catalog = Array.isArray(products) ? products : [];
      if (catalog.length === 0) {
        res.json({
          transcript,
          items: [],
          unregisteredNames: [transcript],
        });
        return;
      }

      const parsed = await parseOrderTranscriptWithGemini(ai, transcript, catalog);
      res.json({ transcript, ...parsed });
    } catch (error) {
      console.error('Error in /api/parse-audio-order:', error);
      res.status(500).json({
        error: 'Erreur lors de la transcription vocale de la commande.',
      });
    }
  });

  app.post('/api/parse-audio-math', async (req, res) => {
    try {
      const { audioBase64, mimeType } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'Enregistrement audio manquant.' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Transcription audio IA indisponible hors ligne.',
        });
        return;
      }

      const transcriptionRes = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || 'audio/webm',
                data: audioBase64,
              },
            },
            {
              text: 'Transcris exactement ce calcul arithmétique dicté en français (chiffres, plus, moins, fois, divisé par, sur). Retourne uniquement le texte transcrit.',
            },
          ],
        },
      });

      const transcript = (transcriptionRes.text || '').trim();
      if (!transcript) {
        res.status(422).json({
          error: 'Aucun chiffre ou opération détecté dans l’audio.',
        });
        return;
      }

      const normalizeRes = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          'Convertis cette dictée de calcul arithmétique en une expression mathématique pure utilisant uniquement des chiffres, espaces et les signes +, -, *, / et parenthèses.',
          'Exemple : "trois mille cinq cents plus deux fois quatre cents moins cinq cents divisé par deux" -> "3500 + 2 * 400 - 500 / 2".',
          `Dictée : "${transcript}"`,
        ].join('\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              expression: {
                type: Type.STRING,
                description: 'Expression arithmétique pure (chiffres et +, -, *, /).',
              },
            },
            required: ['expression'],
          },
        },
      });

      const parsed = JSON.parse((normalizeRes.text ?? '{}').trim()) as {
        expression?: string;
      };
      res.json({
        transcript,
        expression: (parsed.expression || transcript).trim(),
      });
    } catch (error) {
      console.error('Error in /api/parse-audio-math:', error);
      res.status(500).json({
        error: 'Erreur lors de la transcription du calcul vocal.',
      });
    }
  });

  app.post('/api/parse-catalog-products', async (req, res) => {
    try {
      const { transcript, defaultCategory } = req.body as {
        transcript?: string;
        defaultCategory?: string;
      };

      if (!transcript || !transcript.trim()) {
        res.status(400).json({ error: 'Texte produit manquant.' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({ error: 'Service IA indisponible hors ligne.' });
        return;
      }

      const parsed = await parseCatalogProductsTranscriptWithGemini(
        ai,
        transcript,
        defaultCategory || 'Général'
      );
      res.json(parsed);
    } catch (error) {
      console.error('Error in /api/parse-catalog-products:', error);
      res.status(500).json({ error: 'Impossible d’analyser la liste de produits.' });
    }
  });

  app.post('/api/parse-audio-catalog-products', async (req, res) => {
    try {
      const { audioBase64, mimeType, defaultCategory } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        defaultCategory?: string;
      };

      if (!audioBase64) {
        res.status(400).json({ error: 'Audio manquant.' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({ error: 'Transcription audio IA indisponible hors ligne.' });
        return;
      }

      const transcriptionRes = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || 'audio/webm',
                data: audioBase64,
              },
            },
            {
              text: 'Transcris exactement les nouveaux produits dictés en français (nom du produit, prix en chiffres, unité/conditionnement, quantité en stock).',
            },
          ],
        },
      });

      const transcript = (transcriptionRes.text || '').trim();
      if (!transcript) {
        res.status(422).json({ error: 'Aucun produit détecté dans l’audio.' });
        return;
      }

      const parsed = await parseCatalogProductsTranscriptWithGemini(
        ai,
        transcript,
        defaultCategory || 'Général'
      );
      res.json({ transcript, ...parsed });
    } catch (error) {
      console.error('Error in /api/parse-audio-catalog-products:', error);
      res.status(500).json({ error: 'Erreur lors de la transcription des produits.' });
    }
  });

  app.post('/api/recognize-product', async (req, res) => {
    try {
      const { captureDataUrl, products } = req.body as {
        captureDataUrl?: string;
        products?: Array<{
          id: string;
          name: string;
          category: string;
          unit?: string;
          aliases?: string[];
          photoDataUrl?: string;
        }>;
      };

      if (!captureDataUrl || typeof captureDataUrl !== 'string') {
        res.status(400).json({ error: 'Image capturée manquante.' });
        return;
      }

      const capturePart = stripDataUrlPrefix(captureDataUrl);
      if (!capturePart) {
        res.status(400).json({ error: 'Format image invalide.' });
        return;
      }

      const catalog = Array.isArray(products) ? products.slice(0, 60) : [];
      if (catalog.length === 0) {
        res.status(400).json({ error: 'Aucun produit enregistré dans le catalogue.' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Reconnaissance photo IA indisponible hors ligne.',
        });
        return;
      }

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [
        {
          text: [
            'Tu es le moteur de reconnaissance visuelle produit en temps réel de ESPO COMATIQUE.',
            'La PREMIÈRE image ci-dessous montre l’objet présenté devant la caméra du PC ou du téléphone.',
            'Identifie de quel produit du catalogue il s’agit en comparant à la fois avec les photos de référence (quand présentes) ET avec les noms, catégories et mots-clés des produits enregistrés.',
            'Si aucun objet commercial ou aucun produit du catalogue n’est visible (ex: écran vide, plafond, mur), retourne matchedProductId="" avec confidence=0.',
          ].join('\n'),
        },
        { inlineData: capturePart },
      ];

      let attachedPhotoCount = 0;
      for (const p of catalog) {
        parts.push({
          text: `Produit ID="${p.id}" | Nom="${p.name}" | Catégorie="${p.category}" | Unité="${p.unit || ''}" | Mots-clés="${(p.aliases || []).join(', ')}"`,
        });
        if (p.photoDataUrl && attachedPhotoCount < 20) {
          const refPart = stripDataUrlPrefix(p.photoDataUrl);
          if (refPart) {
            parts.push({ inlineData: refPart });
            attachedPhotoCount += 1;
          }
        }
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matchedProductId: {
                type: Type.STRING,
                description: 'ID exact du produit reconnu, ou chaîne vide si non reconnu.',
              },
              confidence: {
                type: Type.NUMBER,
                description: 'Indice de confiance entre 0 et 1.',
              },
              reason: {
                type: Type.STRING,
                description: 'Courte explication visuelle en français.',
              },
            },
            required: ['matchedProductId', 'confidence'],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (error) {
      console.error('Error in /api/recognize-product:', error);
      res.status(500).json({
        error: 'Erreur lors de la reconnaissance visuelle du produit.',
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patchedCode = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patchedCode);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Application non compilée.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ESPO COMATIQUE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
