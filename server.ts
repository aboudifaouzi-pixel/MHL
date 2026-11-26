import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import type { GenerateContentResponse } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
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

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.post('/api/isolate-furniture', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body as {
        imageBase64?: string;
        mimeType?: string;
      };

      if (!imageBase64 || !mimeType) {
        res.status(400).json({ error: 'Image data and mimeType are required.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(200).json({ fallback: true, reason: 'no_api_key' });
        return;
      }

      const prompt = [
        'Analyze this photo and isolate ONLY the single primary furniture piece.',
        'Ignore all walls, floors, curtains, rugs, plants, lamps, side tables, decor, people, and clutter.',
        'Return:',
        '1. title: concise 2-4 word product name.',
        '2. furnitureType: standard furniture name (e.g., Armchair, Chair, Sofa, Coffee table, Desk, Wardrobe, Cabinet, Stool, Bed, Credenza).',
        '3. materials: short materials summary (e.g., "Oak · Linen").',
        '4. boundingBox: tight normalized 0-1000 box [ymin, xmin, ymax, xmax] around ONLY that furniture piece.',
        '5. polygon: 20 to 36 ordered boundary points {x, y} in 0-1000 normalized coordinates tightly tracing the outer contour of ONLY that furniture piece.',
        '6. backgroundPoints: up to 8 interior background points {x, y} (0-1000) located inside open gaps like between chair legs or under a table where background shows through.',
      ].join(' ');

      const response: GenerateContentResponse = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                data: imageBase64,
                mimeType,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              furnitureType: { type: Type.STRING },
              materials: { type: Type.STRING },
              boundingBox: {
                type: Type.OBJECT,
                properties: {
                  ymin: { type: Type.NUMBER },
                  xmin: { type: Type.NUMBER },
                  ymax: { type: Type.NUMBER },
                  xmax: { type: Type.NUMBER },
                },
                required: ['ymin', 'xmin', 'ymax', 'xmax'],
              },
              polygon: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                  },
                  required: ['x', 'y'],
                },
              },
              backgroundPoints: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                  },
                  required: ['x', 'y'],
                },
              },
            },
            required: ['title', 'furnitureType', 'materials', 'boundingBox', 'polygon'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json({ fallback: false, data: parsed });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Segmentation failed';
      console.error('Furniture isolation route error:', message);
      res.status(200).json({ fallback: true, reason: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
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
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Atelier Work server running on http://0.0.0.0:${PORT}`);
  });
}

createServer();
