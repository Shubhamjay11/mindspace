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
const MODEL_ID = 'gemini-3.1-flash-lite';
const FALLBACK_MODEL_ID = 'gemini-3.1-flash-lite';
// ponytail: fixed per-call limit; the main model was seen hanging with no error. Tune if answers legitimately take longer.
const MODEL_TIMEOUT_MS = 20000;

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

type GenParams = Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>;

const EXPLABS_URL = 'https://api.experientiallabs.ai/v1/chat/completions';
const EXPLABS_MODEL = process.env.EXPLABS_MODEL || 'gpt-6-luna'; // in the gateway's free daily tier

// Gemini schemas use 'OBJECT'/'STRING'…; JSON Schema wants lowercase.
function toJsonSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(toJsonSchema);
  if (!schema || typeof schema !== 'object') return schema;
  return Object.fromEntries(
    Object.entries(schema).map(([k, v]) => [k, k === 'type' && typeof v === 'string' ? v.toLowerCase() : toJsonSchema(v)])
  );
}

/** Backup when Gemini is down: same prompt through the Experiential Labs gateway (OpenAI-style). */
async function generateWithBackup(params: GenParams): Promise<{ text: string }> {
  const config = (params.config || {}) as { systemInstruction?: unknown; responseSchema?: unknown; responseMimeType?: string };
  const wantsJson = config.responseMimeType === 'application/json';
  const system = [
    typeof config.systemInstruction === 'string' ? config.systemInstruction : '',
    wantsJson
      ? `Reply with one JSON object only, no markdown, matching this JSON Schema:\n${JSON.stringify(toJsonSchema(config.responseSchema))}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');
  const res = await fetch(EXPLABS_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.EXPLABS_API_KEY}`, 'Content-Type': 'application/json' },
    // Model + messages only: some gateway models reject sampling params.
    body: JSON.stringify({
      model: EXPLABS_MODEL,
      messages: [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content: String(params.contents) }],
    }),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Backup AI failed (${res.status}): ${data?.error?.message || 'no details'}`);
  const text = String(data?.choices?.[0]?.message?.content ?? '')
    .trim()
    .replace(/^```(?:json)?\s*|\s*```$/g, '');
  if (!text) throw new Error('Backup AI returned an empty answer');
  return { text };
}

/** Gemini first (with retries); if it still fails and a gateway key is set, the backup answers instead. */
async function generateContentWithRetry(ai: GoogleGenAI, params: GenParams): Promise<{ text?: string }> {
  try {
    return await geminiWithRetry(ai, params);
  } catch (err) {
    if (!process.env.EXPLABS_API_KEY) throw err;
    try {
      const out = await generateWithBackup(params);
      console.warn('[ai] Gemini failed, answered by backup:', err instanceof Error ? err.message.slice(0, 120) : err);
      return out;
    } catch (backupErr) {
      console.error('[ai] Backup also failed:', backupErr instanceof Error ? backupErr.message : backupErr);
      throw err; // show the original Gemini error
    }
  }
}

async function geminiWithRetry(ai: GoogleGenAI, params: GenParams) {
  const models = [MODEL_ID, MODEL_ID, FALLBACK_MODEL_ID];
  let lastError: unknown;

  for (let attempt = 0; attempt < models.length; attempt++) {
    const model = models[attempt];
    try {
      // A model that never answers would otherwise hang the request; give up and use the fallback.
      return await Promise.race([
        ai.models.generateContent({ ...params, model }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('MODEL_TIMEOUT')), MODEL_TIMEOUT_MS)),
      ]);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'MODEL_TIMEOUT' && model !== FALLBACK_MODEL_ID) {
        attempt = models.length - 2; // jump straight to the fallback
        continue;
      }
      if (!isTransientError(msg) || attempt === models.length - 1) {
        throw msg === 'MODEL_TIMEOUT' ? new Error('The AI took too long to answer (503). Try again.') : err;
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

// Capture: turn what the user said into suggestions they approve, edit or ask to rewrite.
const SUGGESTION_ITEM_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    category: {
      type: Type.STRING,
      description: 'One of: Task, Reminder, Note, Idea, Journal, Goal, Habit, Complete',
    },
    title: { type: Type.STRING },
    description: { type: Type.STRING },
    priority: { type: Type.STRING, description: 'One of: High, Medium, Low' },
    dueDate: { type: Type.STRING, description: 'YYYY-MM-DD ONLY if explicitly stated; otherwise empty string' },
    reminderTime: { type: Type.STRING, description: 'HH:mm if explicitly stated; otherwise empty string' },
    needsDateClarification: { type: Type.BOOLEAN },
    clarificationQuestion: { type: Type.STRING },
    projectAssociationName: { type: Type.STRING, description: 'Best matching existing project name, or empty string' },
    suggestedSubtasks: { type: Type.ARRAY, items: { type: Type.STRING } },
    tags: { type: Type.ARRAY, items: { type: Type.STRING } },
    duplicateWarning: { type: Type.STRING },
    confirmedFacts: { type: Type.STRING },
    inferredSuggestions: { type: Type.STRING },
    targetTaskId: { type: Type.STRING, description: 'For Complete: id of the existing open task; otherwise empty string' },
    habitId: { type: Type.STRING, description: 'For Habit: id of the existing habit; otherwise empty string' },
    mood: { type: Type.STRING, description: 'For Journal: one word mood the user stated (e.g. happy, tired), or empty string' },
  },
  required: [
    'category', 'title', 'description', 'priority', 'dueDate', 'needsDateClarification',
    'clarificationQuestion', 'projectAssociationName', 'suggestedSubtasks', 'tags',
    'duplicateWarning', 'confirmedFacts', 'inferredSuggestions', 'targetTaskId', 'habitId', 'mood',
  ],
};

const SUGGESTION_RULES = `Categories MUST be one of:
- "Task": something to do. "Reminder": something to do at a stated time.
- "Note": something they learned or want to remember (a fact, lesson, how-to, reference). "Idea": something they might build or try.
- "Journal": a diary moment: how their day went, what they did, or how they feel, including about work. Put any stated mood in "mood". Never make a Note from feelings or a day recap.
- "Goal": a longer-term outcome they want ("I want to gain 5 kg"). Title = the goal.
- "Habit": they say they ALREADY did something (past tense) matching one of the Existing Habits ("went to the gym" and a habit "Gym"). Set habitId to that habit's id. If no habit matches, use Journal or Note instead.
- "Complete": they say they finished or did something that matches an Existing open Task ("I finished the ILP dashboard"). Set targetTaskId to that task's exact id and title to that task's title. Only use Complete when they say it is already done and one existing task clearly matches; never invent ids. If nothing matches, use Journal.
- Plans for later ("tonight", "tomorrow", "need to") are Task or Reminder, never Habit or Complete.
Priorities MUST be one of: "High", "Medium", "Low".

STRICT RULES:
1. NEVER invent deadlines. Only set dueDate (YYYY-MM-DD) when a concrete date or clear relative day ("tomorrow", "Friday") is stated.
2. If a timeframe is vague ("soon", "next week sometime"), leave dueDate empty, set needsDateClarification true and write a short clarificationQuestion.
3. confirmedFacts = what the user actually wrote; inferredSuggestions = what you inferred (category, priority, project, subtasks).
4. Put a short duplicateWarning when a new Task looks like an Existing Task, naming that task by its title, never its id (empty string otherwise).
5. Split several independent thoughts into separate items. Never silently drop a thought.
6. Use empty strings for fields that don't apply.`;

app.post('/api/ai/organise', async (req, res) => {
  try {
    const {
      text,
      existingProjects = [],
      existingTasks = [],
      existingHabits = [],
      existingGoals = [],
      currentDate,
      rewrite,
    } = req.body;
    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Capture text is required.' });
      return;
    }

    const context = `The user captured this at: ${currentDate || new Date().toISOString()}. Work out relative days ("tomorrow", "Friday") from that moment.

Existing Projects: ${JSON.stringify(existingProjects.slice(0, 30))}
Existing open Tasks: ${JSON.stringify(existingTasks.slice(0, 80))}
Existing Habits: ${JSON.stringify(existingHabits.slice(0, 30))}
Existing Goals: ${JSON.stringify(existingGoals.slice(0, 20))}

What the user captured:
"""
${text}
"""`;

    const rewriteBlock =
      rewrite && typeof rewrite.instruction === 'string'
        ? `

Rewrite ONLY this one suggestion, following the user's instruction. Return exactly one item.
Current suggestion: ${JSON.stringify(rewrite.item)}
User's instruction: "${rewrite.instruction.slice(0, 500)}"`
        : '';

    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      contents: context + rewriteBlock,
      config: {
        systemInstruction: `You are MindSpace's calm, precise assistant. The user captured some thoughts. Suggest where each one belongs; the user will approve, edit or ask you to rewrite each suggestion before anything is saved.
${SUGGESTION_RULES}`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING, description: 'One calm sentence on what was found.' },
            items: { type: Type.ARRAY, items: SUGGESTION_ITEM_SCHEMA },
          },
          required: ['summary', 'items'],
        },
      },
    });

    res.json(JSON.parse((response.text ?? '{"summary":"","items":[]}').trim()));
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// Day Report: written once a day from the user's own records. Goal statuses are computed
// by the app; the model only words the report.
app.post('/api/ai/day-report', async (req, res) => {
  try {
    const { facts, currentDate } = req.body;
    if (!facts) {
      res.status(400).json({ error: 'Day facts are required.' });
      return;
    }
    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      contents: `Date: ${currentDate || new Date().toISOString()}
The user's real records for today and the last 7 days:
${JSON.stringify(facts)}`,
      config: {
        systemInstruction: `Write the user's end-of-day report. Speak to them as "you", warm and honest, like a good coach.
RULES:
1. Use ONLY the records given. Every point must name the real task, habit, goal or entry it is based on. Never invent achievements.
2. "standing": one short sentence on where they stand today compared with their usual week.
3. "wentWell": 2-3 short points on what they did well. If almost nothing happened, say one kind, true thing.
4. "toImprove": 2-3 short, specific points on what to improve tomorrow (overdue tasks, missed habits, goals with no activity). No nagging, no shame, no scores.
5. Keep each point under 20 words.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            standing: { type: Type.STRING },
            wentWell: { type: Type.ARRAY, items: { type: Type.STRING } },
            toImprove: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['standing', 'wentWell', 'toImprove'],
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// Diary: turn one day's captures and finished things into a short first-person diary page.
app.post('/api/ai/diary', async (req, res) => {
  try {
    const { dateKey, captures = [], done = [], entries = [] } = req.body;
    if (!dateKey || typeof dateKey !== 'string') {
      res.status(400).json({ error: 'dateKey is required.' });
      return;
    }
    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      contents: `Day: ${dateKey}
What the user captured that day (time + their own words):
${JSON.stringify(captures.slice(0, 60))}
What they finished that day:
${JSON.stringify(done.slice(0, 60))}
Diary lines they wrote themselves:
${JSON.stringify(entries.slice(0, 20))}`,
      config: {
        systemInstruction: `Write the user's personal diary page for this day, in first person ("I"), as if they wrote it.
RULES:
1. Use ONLY what is given. Never invent events, people, places or feelings.
2. Include how they felt whenever they said so, in their own tone. Work notes count too: say what they worked on.
3. Tell the day in time order where times are given. Warm, plain, honest. No headings, no lists, no advice.
4. 3 to 8 sentences. If there is very little, write 1 or 2 true sentences.
5. "mood": one word for how the day felt, only if they expressed a feeling; otherwise empty string.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            text: { type: Type.STRING },
            mood: { type: Type.STRING },
          },
          required: ['text', 'mood'],
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (err) {
    handleGeminiError(res, err);
  }
});

// Ask: answer questions about the user's own records, including date ranges. Read-only.
app.post('/api/ai/ask', async (req, res) => {
  try {
    const { question, history = [], records = [], currentDate } = req.body;
    if (!question || typeof question !== 'string') {
      res.status(400).json({ error: 'Question is required.' });
      return;
    }
    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      contents: `Current local date/time: ${currentDate || new Date().toISOString()}

THE USER'S RECORDS (the only source of truth). Each has an id, type, title and dates:
${JSON.stringify(records.slice(0, 900))}

EARLIER IN THIS CONVERSATION:
${JSON.stringify(history.slice(-8))}

QUESTION:
${question}`,
      config: {
        systemInstruction: `You are MindSpace's Ask feature. Answer questions about the user's own records.
RULES:
1. Use ONLY the records given. If nothing matches, say so plainly. Never invent records, dates or ids.
2. For time questions ("between 1 and 15 Nov", "last week", "yesterday"), first set rangeStart and rangeEnd from the current date. Then include a record only if its date is on or after rangeStart and on or before rangeEnd (compare the YYYY-MM-DD strings). Use completedAt for finished tasks, date for journal entries, createdAt for captures, notes and ideas, checkins for habits.
3. The answer text itself must list every matching item by name with its date, as bullet lines starting with "- ", one per line. Never write "the following:" without the list. Start with a one-line summary.
4. Also list every record you used in "sources" with its exact id, type and title. Check every record against the date range; don't skip any.
5. You cannot change anything. If the user asks you to create or change something, tell them to capture it from Home.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            rangeStart: { type: Type.STRING, description: 'If the question is about a time period: its first day, YYYY-MM-DD. Otherwise empty.' },
            rangeEnd: { type: Type.STRING, description: 'If the question is about a time period: its last day, YYYY-MM-DD. Otherwise empty.' },
            answer: { type: Type.STRING, description: 'Markdown answer.' },
            sources: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  type: { type: Type.STRING },
                  title: { type: Type.STRING },
                },
                required: ['id', 'type', 'title'],
              },
            },
          },
          required: ['rangeStart', 'rangeEnd', 'answer', 'sources'],
          propertyOrdering: ['rangeStart', 'rangeEnd', 'answer', 'sources'],
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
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

// Work tab: tidy one log line
app.post('/api/ai/work-refine', async (req, res) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.slice(0, 2000).trim() : '';
    if (!text) {
      res.status(400).json({ error: 'Text is required.' });
      return;
    }
    const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n).trim() : '');
    const instruction = str(req.body?.instruction, 300) || 'Clear and short, like a standup bullet. Start with a verb when it is a task.';
    const avoid = str(req.body?.avoid, 2000); // "Try again": give something different from this
    const ai = getGeminiClient();
    const response = await generateContentWithRetry(ai, {
      contents: `Line: ${text}\nHow to rewrite it: ${instruction}${avoid ? `\nDo not repeat this earlier version; word it differently: ${avoid}` : ''}`,
      config: {
        systemInstruction:
          'You rewrite one work-log line the way the user asks. Keep every fact, name, number and #tag exactly; add nothing that is not in the line or the instruction. Keep it one line. No full stop at the end. Reply with the rewritten line only.',
        responseMimeType: 'application/json',
        responseSchema: { type: Type.OBJECT, properties: { text: { type: Type.STRING } }, required: ['text'] },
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
