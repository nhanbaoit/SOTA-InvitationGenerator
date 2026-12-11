import 'dotenv/config';
import express from 'express';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function createGeminiClient() {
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

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(max, Math.max(min, num)) * 10) / 10;
}

const VALID_KINDS = new Set([
  'recipientBlock',
  'senderBlock',
  'custom',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.post('/api/analyze-invitation', async (req, res) => {
    try {
      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Chưa tìm thấy khóa API AI trên máy chủ. Bạn có thể bấm "Khoanh vùng trên thiệp" để kéo chọn vị trí trực tiếp.',
        });
        return;
      }

      const body = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
      };

      if (typeof body?.imageBase64 !== 'string' || !body.imageBase64.trim()) {
        res.status(400).json({ error: 'Thiếu dữ liệu ảnh để phân tích.' });
        return;
      }

      const rawBase64 = body.imageBase64.replace(
        /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
        ''
      );
      if (rawBase64.length > 14 * 1024 * 1024) {
        res.status(413).json({ error: 'Ảnh tải lên vượt quá dung lượng cho phép.' });
        return;
      }

      const mimeType =
        typeof body.mimeType === 'string' && /^image\/(jpeg|png|webp)$/i.test(body.mimeType)
          ? body.mimeType
          : 'image/jpeg';

      const prompt = [
        'Hãy xác định chính xác vị trí đặt TÊN NGƯỜI NHẬN (và nếu có thì vị trí NGƯỜI GỬI) trên ảnh thiệp mời này.',
        'Sử dụng hệ tọa độ chuẩn 0 đến 1000 của ảnh: [ymin, xmin, ymax, xmax] (0 là mép trên/trái, 1000 là mép dưới/phải).',
        'QUY TẮC QUAN TRỌNG:',
        '1. Chỉ trả về TỐI ĐA 1 khối "recipientBlock" duy nhất (GỘP CHUNG cả khung tên + chức danh người nhận nếu có vào cùng 1 hình chữ nhật!).',
        '   - Nếu thiệp đã có bảng tên/khung hình chữ nhật sẵn (ví dụ bảng tên màu kem đào chứa tên và chức danh như "LƯU NGUYỄN XUÂN VŨ / BÍ THƯ..."), đặt [ymin, xmin, ymax, xmax] ôm VỪA KHÍT toàn bộ bảng tên đó.',
        '   - Nếu thiệp in tên người nhận trực tiếp lên nền (ví dụ "Olivia Wilson"), đặt [ymin, xmin, ymax, xmax] ôm gọn dòng tên đó.',
        '   - Nếu thiệp để 1 vùng trống chờ điền tên (ví dụ dưới chữ "Trân trọng kính mời"), đặt coverOriginal: false.',
        '2. CHỈ thêm "senderBlock" nếu trên thiệp thực sự có chữ ký hoặc vùng tên người mời riêng biệt (không nhầm với tiêu đề, ngày giờ, địa chỉ, hoặc logo).',
        '3. TUYỆT ĐỐI KHÔNG chọn nhầm vùng nền hoa văn, đèn chùm, sân khấu, ngày giờ, địa chỉ, hay khung ảnh.',
        '4. Xác định styleVariant: "summit-peach" nếu là bảng tên kem đào viền bo góc kiểu Hội nghị, ngược lại dùng "paper-mask".',
      ].join('\n');

      const callVisionModel = async (
        model: string,
        thinkingLevel: ThinkingLevel
      ) => {
        return ai.models.generateContent({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: rawBase64,
                },
              },
              { text: prompt },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                slots: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      kind: {
                        type: Type.STRING,
                        description: 'recipientBlock hoặc senderBlock',
                      },
                      label: {
                        type: Type.STRING,
                        description: 'Khung người nhận hoặc Khung người gửi',
                      },
                      ymin: { type: Type.INTEGER, description: '0..1000' },
                      xmin: { type: Type.INTEGER, description: '0..1000' },
                      ymax: { type: Type.INTEGER, description: '0..1000' },
                      xmax: { type: Type.INTEGER, description: '0..1000' },
                      fontStyle: {
                        type: Type.STRING,
                        description: 'serif | script | sans',
                      },
                      uppercase: { type: Type.BOOLEAN },
                      textColor: {
                        type: Type.STRING,
                        description: 'Mã màu hex của chữ gốc, ví dụ #960000 hoặc #5a4634',
                      },
                      styleVariant: {
                        type: Type.STRING,
                        description: 'paper-mask | summit-peach',
                      },
                      coverOriginal: {
                        type: Type.BOOLEAN,
                        description: 'true nếu có chữ in sẵn cần che, false nếu là ô trống.',
                      },
                    },
                    required: ['kind', 'label', 'ymin', 'xmin', 'ymax', 'xmax'],
                  },
                },
              },
              required: ['slots'],
            },
          },
        });
      };

      const candidates: Array<{
        model: string;
        thinkingLevel?: ThinkingLevel;
      }> = [
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
        { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
        { model: 'gemini-2.5-flash' },
      ];

      let response;
      let lastErr: unknown = null;
      for (const candidate of candidates) {
        try {
          if (candidate.thinkingLevel !== undefined) {
            response = await callVisionModel(
              candidate.model,
              candidate.thinkingLevel
            );
          } else {
            response = await ai.models.generateContent({
              model: candidate.model,
              contents: {
                parts: [
                  { inlineData: { mimeType, data: rawBase64 } },
                  { text: prompt },
                ],
              },
              config: {
                responseMimeType: 'application/json',
              },
            });
          }
          if (response) break;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : '';
          if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429')) {
            await new Promise((r) => setTimeout(r, 350));
            continue;
          }
          throw err;
        }
      }

      if (!response) {
        const lastMsg = lastErr instanceof Error ? lastErr.message : '';
        if (
          lastMsg.includes('503') ||
          lastMsg.includes('UNAVAILABLE') ||
          lastMsg.includes('429')
        ) {
          res.json({ slots: [], busyFallback: true });
          return;
        }
        throw lastErr;
      }

      const rawText = (response.text ?? '').trim();
      const cleanedJson = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const parsed = JSON.parse(cleanedJson) as {
        slots?: Array<Record<string, unknown>>;
      };

      const rawSlots = Array.isArray(parsed?.slots) ? parsed.slots : [];
      const slots = rawSlots.slice(0, 2).map((item, idx) => {
        const rawKind = typeof item.kind === 'string' ? item.kind : 'recipientBlock';
        const kind = VALID_KINDS.has(rawKind) ? rawKind : 'recipientBlock';

        const ymin = clamp(item.ymin, 0, 960, 520);
        const xmin = clamp(item.xmin, 0, 900, 100);
        const ymax = clamp(item.ymax, ymin + 35, 1000, ymin + 100);
        const xmax = clamp(item.xmax, xmin + 120, 1000, xmin + 750);

        const topPct = Math.round((ymin / 10) * 10) / 10;
        const leftPct = Math.round((xmin / 10) * 10) / 10;
        const heightPct = clamp((ymax - ymin) / 10, 3.5, 35, 10);
        const widthPct = clamp((xmax - xmin) / 10, 12, 96, 75);

        const textColor =
          typeof item.textColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(item.textColor)
            ? item.textColor
            : '#212529';
        const fontStyle =
          item.fontStyle === 'serif' ||
          item.fontStyle === 'script' ||
          item.fontStyle === 'sans'
            ? item.fontStyle
            : 'serif';
        const styleVariant =
          item.styleVariant === 'summit-peach' ? 'summit-peach' : 'paper-mask';

        return {
          id: `ai-slot-${idx + 1}`,
          kind,
          label:
            kind === 'senderBlock'
              ? 'Khung người gửi'
              : 'Khung người nhận',
          text: '',
          topPct,
          leftPct,
          widthPct,
          heightPct,
          fontStyle,
          fontWeight: 'bold',
          uppercase: Boolean(item.uppercase),
          align: 'center',
          textColor: styleVariant === 'summit-peach' ? '#960000' : textColor,
          styleVariant,
          maskShape: styleVariant === 'summit-peach' ? 'pill' : 'rect',
          coverOriginal:
            typeof item.coverOriginal === 'boolean' ? item.coverOriginal : true,
        };
      });

      res.json({ slots });
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Lỗi không xác định khi phân tích thiệp mời bằng AI.';
      console.error('[analyze-invitation]', err);
      res.status(502).json({
        error: `Không thể phân tích bố cục thiệp bằng AI: ${message}`,
      });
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
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
