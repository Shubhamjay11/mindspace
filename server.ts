import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);
const MODEL_ID = 'gemini-4-hydrogen';
const FALLBACK_MODEL_ID = 'gemini-3.1-flash-lite';

app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  const key = process.env.GEMINI_API_KEY;
  res.json({
    ok: true,
    geminiConfigured: Boolean(key && key !== 'MY_GEMINI_API_KEY'),
    model: MODEL_ID,
  });
});

// Every other /api route needs a verified Firebase sign-in, so a public URL
// can't be used to spend the Gemini quota. Firebase's documented third-party
// JWT verification: Google-signed RS256, issuer/audience = our project.
const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
const firebaseJwks = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);
// Comma-separated emails allowed to use the API. Unset = any verified account.
const ALLOWED_EMAILS = (process.env.ALLOWED_EMAILS || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

app.use('/api', async (req, res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) {
    res.status(401).json({ error: 'Sign in to use AI features.' });
    return;
  }
  try {
    const { payload } = await jwtVerify(token, firebaseJwks, {
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      audience: FIREBASE_PROJECT_ID,
      algorithms: ['RS256'],
    });
    const email = String(payload.email || '').toLowerCase();
    if (!payload.sub || payload.email_verified !== true) {
      res.status(403).json({ error: 'Verify your email address to use AI features.' });
      return;
    }
    if (ALLOWED_EMAILS.length > 0 && !ALLOWED_EMAILS.includes(email)) {
      res.status(403).json({ error: 'This account is not allowed to use AI features.' });
      return;
    }
    // ponytail: no per-user rate limit yet; the allowlist covers personal use. Add one before opening sign-ups.
    next();
  } catch {
    res.status(401).json({ error: 'Your session expired. Sign in again.' });
  }
});

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.');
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

function extractReadableErrorMessage(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) return String(parsed.error.message);
    if (parsed?.message) return String(parsed.message);
  } catch {
    const start = raw.indexOf('{');
    if (start !== -1) {
      try {
        const parsed = JSON.parse(raw.slice(start));
        if (parsed?.error?.message) return String(parsed.error.message);
      } catch {
        // ignore nested parse error
      }
    }
  }
  return raw;
}

function isTransientError(message: string): boolean {
  return (
    message.includes('503') ||
    message.includes('UNAVAILABLE') ||
    message.includes('high demand') ||
    message.includes('500') ||
    message.includes('INTERNAL')
  );
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>
) {
  const models = [MODEL_ID, MODEL_ID, FALLBACK_MODEL_ID];
  let lastError: unknown;

  for (let attempt = 0; attempt < models.length; attempt++) {
    const model = models[attempt];
    try {
      return await ai.models.generateContent({ ...params, model });
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!isTransientError(msg) || attempt === models.length - 1) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
  throw lastError;
}

function handleGeminiError(res: express.Response, err: unknown) {
  const rawMessage = err instanceof Error ? err.message : 'Unexpected Gemini API error';
  const message = extractReadableErrorMessage(rawMessage);
  const status = rawMessage.includes('GEMINI_API_KEY is not configured')
    ? 503
    : rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')
    ? 429
    : rawMessage.includes('403') || rawMessage.includes('PERMISSION_DENIED')
    ? 403
    : rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')
    ? 503
    : 500;
  res.status(status).json({ error: message });
}

// Screen 3: Organise Brain Dump into structured actionable cards
app.post('/api/ai/organise', async (req, res) => {
  try {
    const { text, existingProjects = [], existingTasks = [], currentDate } = req.body;
    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Brain dump text is required.' });
      return;
    }

    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      contents: `Current local date/time: ${currentDate || new Date().toISOString()}

Existing Projects:
${JSON.stringify(existingProjects.slice(0, 30))}

Existing Tasks (for duplicate detection):
${JSON.stringify(existingTasks.slice(0, 60))}

Brain Dump to organise:
"""
${text}
"""`,
      config: {
        systemInstruction: `You are MindSpace's calm, precise personal thought organiser.
Analyse the user's Brain Dump and split multiple independent thoughts into distinct structured items.
Categories MUST be one of: "Task", "Reminder", "Note", "Idea", "Learning", "ProjectInfo", "Thought".
Priorities MUST be one of: "High", "Medium", "Low".

STRICT RULES:
1. NEVER invent deadlines or due dates. Only populate dueDate (YYYY-MM-DD) if a concrete date or clear relative day (like "tomorrow", "Friday") is explicitly stated in the Brain Dump.
2. If a date or timeframe is ambiguous (e.g. "soon", "next week sometime", "before the trip"), set dueDate to null, set needsDateClarification to true, and write a brief clarificationQuestion.
3. Clearly distinguish confirmedFacts (explicitly written by the user) from inferredSuggestions (what you inferred, such as priority, category, subtasks, or project match).
4. Detect potential duplicates against the provided Existing Tasks list and put a brief warning in duplicateWarning (or empty string if none).
5. Preserve all meaningful user detail without silently dropping thoughts.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING, description: 'A 1-sentence calm summary of what was found in the brain dump.' },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  category: {
                    type: Type.STRING,
                    description: 'One of: Task, Reminder, Note, Idea, Learning, ProjectInfo, Thought',
                  },
                  priority: {
                    type: Type.STRING,
                    description: 'One of: High, Medium, Low',
                  },
                  dueDate: {
                    type: Type.STRING,
                    description: 'YYYY-MM-DD ONLY if explicitly stated; otherwise empty string',
                  },
                  reminderTime: {
                    type: Type.STRING,
                    description: 'Optional HH:mm or ISO time if explicitly stated; otherwise empty string',
                  },
                  needsDateClarification: { type: Type.BOOLEAN },
                  clarificationQuestion: { type: Type.STRING },
                  projectAssociationName: {
                    type: Type.STRING,
                    description: 'Best matching existing project name, or empty string if none',
                  },
                  suggestedSubtasks: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  tags: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  duplicateWarning: { type: Type.STRING },
                  confirmedFacts: { type: Type.STRING },
                  inferredSuggestions: { type: Type.STRING },
                },
                required: [
                  'title',
                  'description',
                  'category',
                  'priority',
                  'dueDate',
                  'needsDateClarification',
                  'clarificationQuestion',
                  'projectAssociationName',
                  'suggestedSubtasks',
                  'tags',
                  'duplicateWarning',
                  'confirmedFacts',
                  'inferredSuggestions',
                ],
              },
            },
          },
          required: ['summary', 'items'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{"summary":"","items":[]}').trim());
    res.json(parsed);
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// Screen 7: AI Companion chat with grounded records and approval-gated proposed actions
app.post('/api/ai/chat', async (req, res) => {
  try {
    const { message, history = [], context, currentDate } = req.body;
    if (!message || typeof message !== 'string') {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      contents: `Current local date/time: ${currentDate || new Date().toISOString()}

USER'S ACTUAL MINDSPACE RECORDS (use ONLY these real records as source truth):
${JSON.stringify(context)}

CONVERSATION HISTORY:
${JSON.stringify(history.slice(-10))}

USER MESSAGE:
${message}`,
      config: {
        systemInstruction: `You are MindSpace's AI Companion — a calm, grounded thinking partner.
RULES:
1. Ground every answer in the user's actual saved MindSpace records provided in the context.
2. NEVER pretend to have access to data or records not present in the context. If something is missing, say so honestly.
3. Reference relevant source records in referencedRecords using their exact id, type, and title.
4. When the user asks to create tasks, notes, ideas, or a daily plan, put them in proposedActions so the user can review and approve them before saving. Never claim an action has already been saved.
5. Keep responses concise, structured, and calming.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING, description: 'Clear, helpful response in clean markdown prose.' },
            referencedRecords: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  type: { type: Type.STRING, description: 'task | note | idea | project | brainDump | review' },
                  title: { type: Type.STRING },
                },
                required: ['id', 'type', 'title'],
              },
            },
            proposedActions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  actionType: { type: Type.STRING, description: 'create_task | create_note | create_idea | update_task_due' },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  priority: { type: Type.STRING },
                  dueDate: { type: Type.STRING },
                  projectId: { type: Type.STRING },
                  targetTaskId: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                },
                required: ['actionType', 'title', 'description', 'rationale'],
              },
            },
          },
          required: ['reply', 'referencedRecords', 'proposedActions'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// Screen 5: Notes AI actions (Summarise, Extract action items, Key points, Find related)
app.post('/api/ai/note-action', async (req, res) => {
  try {
    const { action, note, otherNotes = [] } = req.body;
    if (!note || !action) {
      res.status(400).json({ error: 'Note and action are required.' });
      return;
    }

    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      contents: `Action requested: ${action}

Target Note:
Title: ${note.title}
Content:
${note.content}

Other Notes in MindSpace (for finding related notes):
${JSON.stringify(otherNotes.map((n: { id: string; title: string; tags: string[]; content: string }) => ({
  id: n.id,
  title: n.title,
  tags: n.tags,
  snippet: n.content.slice(0, 240),
})))}`,
      config: {
        systemInstruction: `You are MindSpace's Note assistant. Perform the requested action cleanly without inventing facts not present in the note.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
            extractedTasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  priority: { type: Type.STRING },
                },
                required: ['title', 'priority'],
              },
            },
            relatedNotes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
                required: ['id', 'title', 'reason'],
              },
            },
          },
          required: ['summary', 'keyPoints', 'extractedTasks', 'relatedNotes'],
        },
      },
    });

    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// Screen 5: Expand Idea
app.post('/api/ai/idea-expand', async (req, res) => {
  try {
    const { idea } = req.body;
    if (!idea) {
      res.status(400).json({ error: 'Idea is required.' });
      return;
    }

    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      contents: `Idea to expand:
${JSON.stringify(idea)}`,
      config: {
        systemInstruction: `Help the user develop this idea clearly. Provide refined problem framing, proposed approach, key risks/questions to validate, and 3-5 concrete starter tasks.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            expandedAnalysis: { type: Type.STRING },
            refinedProblem: { type: Type.STRING },
            refinedSolution: { type: Type.STRING },
            validationQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestedTasks: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['expandedAnalysis', 'refinedProblem', 'refinedSolution', 'validationQuestions', 'suggestedTasks'],
        },
      },
    });

    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// Screen 6: Project Summary & Suggested Next Actions
app.post('/api/ai/project-summary', async (req, res) => {
  try {
    const { project, tasks = [], notes = [], ideas = [] } = req.body;
    if (!project) {
      res.status(400).json({ error: 'Project is required.' });
      return;
    }

    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      contents: `Project: ${JSON.stringify(project)}
Linked Tasks: ${JSON.stringify(tasks)}
Linked Notes: ${JSON.stringify(notes.map((n: { title: string; content: string }) => ({ title: n.title, snippet: n.content.slice(0, 300) })))}
Linked Ideas: ${JSON.stringify(ideas)}`,
      config: {
        systemInstruction: `Summarise this project's real status based strictly on the provided linked records. Suggest 2-4 concrete next actions that are not already duplicated in pending tasks.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            momentumNote: { type: Type.STRING },
            suggestedNextActions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  priority: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
                required: ['title', 'priority', 'reason'],
              },
            },
          },
          required: ['summary', 'momentumNote', 'suggestedNextActions'],
        },
      },
    });

    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// Screen 8: Daily or Weekly Review AI preparation
app.post('/api/ai/review', async (req, res) => {
  try {
    const { type, data, currentDate } = req.body;
    if (!type || !data) {
      res.status(400).json({ error: 'Review type and data are required.' });
      return;
    }

    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      contents: `Review Type: ${type}
Current Local Date: ${currentDate || new Date().toISOString()}
Actual Records Snapshot:
${JSON.stringify(data)}`,
      config: {
        systemInstruction: `Prepare a calm, honest ${type} review grounded strictly in the user's real completed tasks, unfinished/overdue tasks, projects, notes, and ideas. Do not invent achievements.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            keyAccomplishments: { type: Type.ARRAY, items: { type: Type.STRING } },
            attentionAreas: { type: Type.ARRAY, items: { type: Type.STRING } },
            nextPeriodSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['summary', 'keyAccomplishments', 'attentionAreas', 'nextPeriodSuggestions'],
        },
      },
    });

    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// Screen 9: AI Semantic Search across user records
app.post('/api/ai/semantic-search', async (req, res) => {
  try {
    const { query, corpus = [] } = req.body;
    if (!query || typeof query !== 'string') {
      res.status(400).json({ error: 'Query is required.' });
      return;
    }

    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      contents: `Search Query: "${query}"

Records Corpus:
${JSON.stringify(corpus.slice(0, 100))}`,
      config: {
        systemInstruction: `Match the user's search query semantically against ONLY the provided records. Return up to 12 genuine matches ordered by relevance. Never fabricate record IDs.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  recordType: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
                required: ['id', 'recordType', 'reason'],
              },
            },
          },
          required: ['matches'],
        },
      },
    });

    res.json(JSON.parse((response.text ?? '{"matches":[]}').trim()));
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// Optional Google Apps Script proxy to avoid browser CORS issues with Apps Script 302 redirects
app.post('/api/sheets/proxy', async (req, res) => {
  try {
    const { scriptUrl, payload } = req.body;
    if (!scriptUrl || typeof scriptUrl !== 'string' || !scriptUrl.startsWith('https://script.google.com/')) {
      res.status(400).json({ error: 'A valid Google Apps Script URL (https://script.google.com/...) is required.' });
      return;
    }

    const response = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'follow',
    });

    const text = await response.text();
    try {
      const json = JSON.parse(text);
      res.status(response.ok ? 200 : response.status).json(json);
    } catch {
      res.status(502).json({
        error: 'Google Apps Script returned a non-JSON response. Ensure the Web App is deployed with access set to "Anyone".',
        raw: text.slice(0, 300),
      });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to reach Google Apps Script URL.';
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        // The socket is shared via `ws` above; passing it to hmr too attached it twice and crashed on restart.
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`MindSpace server listening on http://0.0.0.0:${PORT}`);
  });
}

// On Vercel, api/index.ts imports this app and Vercel serves dist/ itself.
if (!process.env.VERCEL) startServer();

export default app;
