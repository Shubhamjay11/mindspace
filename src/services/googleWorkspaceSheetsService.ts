import { MindSpaceDatabase } from '../types/mindspace';
import { clearAccessToken, getAccessToken } from './googleAuthService';

export const MINDSPACE_SHEET_TABS = [
  'BrainDump',
  'Tasks',
  'Subtasks',
  'Notes',
  'Ideas',
  'Projects',
  'ProjectLinks',
  'Reviews',
  'AIHistory',
  'Settings',
  'ActivityLog',
  'Goals',
  'Habits',
  'WorkLog',
] as const;

export type MindSpaceSheetTab = (typeof MINDSPACE_SHEET_TABS)[number];

const HEADER_ROW = ['id', 'updatedAt', 'archived', 'payloadJson', 'summary'];

export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheetTitles: string[];
}

async function requireToken(): Promise<string> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Google sign-in is required to access Google Sheets.');
  }
  return token;
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{15,}$/.test(trimmed)) return trimmed;
  return null;
}

async function googleApiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = await requireToken();
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {}),
      },
    });
  } catch {
    throw new Error(
      'Unable to reach Google Sheets API. Check your internet connection or browser blockers and try again.'
    );
  }

  if (res.status === 401) {
    clearAccessToken();
    throw new Error('Google session expired. Please sign in with Google again.');
  }

  const text = await res.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { error: { message: text || `HTTP ${res.status}` } };
  }

  if (!res.ok) {
    const rawMessage: string =
      parsed?.error?.message ||
      (typeof parsed?.error === 'string' ? parsed.error : '') ||
      `Google API request failed (${res.status})`;

    const details: any[] = Array.isArray(parsed?.error?.details) ? parsed.error.details : [];
    const errorsList: any[] = Array.isArray(parsed?.error?.errors) ? parsed.error.errors : [];
    const reasons = [
      ...details.map((d) => d?.reason).filter(Boolean),
      ...errorsList.map((e) => e?.reason).filter(Boolean),
    ];

    if (
      res.status === 403 &&
      (reasons.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT') ||
        reasons.includes('insufficientPermissions') ||
        /insufficient.*(scope|permission)/i.test(rawMessage))
    ) {
      throw new Error(
        'Missing Google Sheets or Drive permissions. Sign out and sign in with Google again, and make sure all Drive & Sheets permissions are checked.'
      );
    }

    if (
      res.status === 403 &&
      (reasons.includes('SERVICE_DISABLED') ||
        /has not been used in project|is disabled/i.test(rawMessage))
    ) {
      throw new Error(rawMessage);
    }

    throw new Error(rawMessage);
  }

  return parsed as T;
}

function escapeSheetRange(title: string, range: string): string {
  const safe = title.replace(/'/g, "''");
  return `'${safe}'!${range}`;
}

function summarizeRecord(tab: MindSpaceSheetTab, r: any): string {
  if (!r || typeof r !== 'object') return '';
  if (tab === 'Tasks' || tab === 'Subtasks' || tab === 'Notes' || tab === 'Ideas' || tab === 'AIHistory') {
    return String(r.title || '').slice(0, 120);
  }
  if (tab === 'Projects' || tab === 'Goals' || tab === 'Habits') return String(r.name || '').slice(0, 120);
  if (tab === 'WorkLog') return `${r.date || ''} · ${r.status || ''} · ${String(r.text || '')}`.slice(0, 120);
  if (tab === 'BrainDump') return String(r.content || '').split('\n')[0].slice(0, 120);
  if (tab === 'Reviews') return `${r.type || ''} · ${r.dateKey || ''}`.trim();
  if (tab === 'ProjectLinks') return String(r.label || r.url || r.targetType || '').slice(0, 120);
  if (tab === 'Settings') return String(r.userName || 'MindSpace Settings');
  if (tab === 'ActivityLog') return `${r.action || ''} ${r.entityType || ''}: ${r.entityTitle || ''}`.slice(0, 120);
  return '';
}

function safePayloadString(tab: MindSpaceSheetTab, r: any): string {
  let json = JSON.stringify(r);
  if (json.length <= 49000) return json;
  if (tab === 'AIHistory' && Array.isArray(r.messages) && r.messages.length > 2) {
    const trimmed = { ...r, messages: r.messages.slice(-12) };
    json = JSON.stringify(trimmed);
  }
  return json.slice(0, 49500);
}

function toSheetRows(tab: MindSpaceSheetTab, records: any[]): (string | boolean)[][] {
  const rows: (string | boolean)[][] = [HEADER_ROW];
  if (!Array.isArray(records)) return rows;
  for (const r of records) {
    if (!r || typeof r !== 'object') continue;
    rows.push([
      String(r.id || ''),
      String(r.updatedAt || r.timestamp || new Date().toISOString()),
      Boolean(r.archived),
      safePayloadString(tab, r),
      summarizeRecord(tab, r),
    ]);
  }
  return rows;
}

export async function listUserSpreadsheets(): Promise<DriveSpreadsheetFile[]> {
  const query = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,webViewLink)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&orderBy=modifiedTime+desc&pageSize=30`;
  const data = await googleApiFetch<{ files?: DriveSpreadsheetFile[] }>(url);
  return data.files || [];
}

export async function getSpreadsheetMetadata(spreadsheetId: string): Promise<SpreadsheetMetadata> {
  const fields = encodeURIComponent('spreadsheetId,properties.title,spreadsheetUrl,sheets.properties(sheetId,title)');
  const data = await googleApiFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=${fields}`);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    spreadsheetUrl: data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    sheetTitles: (data.sheets || [])
      .map((s) => s.properties?.title || '')
      .filter(Boolean),
  };
}

export async function ensureMindSpaceTabs(spreadsheetId: string): Promise<SpreadsheetMetadata> {
  const meta = await getSpreadsheetMetadata(spreadsheetId);
  const existing = new Set(meta.sheetTitles);
  const missing = MINDSPACE_SHEET_TABS.filter((tab) => !existing.has(tab));

  if (missing.length > 0) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missing.map((title) => ({
            addSheet: {
              properties: {
                title,
                gridProperties: { frozenRowCount: 1 },
              },
            },
          })),
        }),
      }
    );
    return {
      ...meta,
      sheetTitles: [...meta.sheetTitles, ...missing],
    };
  }

  return meta;
}

export interface CreateMindSpaceSpreadsheetResult {
  metadata: SpreadsheetMetadata;
  syncedAt: string | null;
  writeError?: string;
}

export async function createMindSpaceSpreadsheet(
  title: string,
  initialDb: MindSpaceDatabase
): Promise<CreateMindSpaceSpreadsheetResult> {
  const cleanTitle = title.trim() || 'MindSpace — Personal Productivity OS';
  const created = await googleApiFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{ properties?: { title?: string } }>;
  }>('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: cleanTitle },
      sheets: MINDSPACE_SHEET_TABS.map((tab) => ({
        properties: {
          title: tab,
          gridProperties: { frozenRowCount: 1 },
        },
      })),
    }),
  });

  const meta: SpreadsheetMetadata = {
    spreadsheetId: created.spreadsheetId,
    title: created.properties?.title || cleanTitle,
    spreadsheetUrl:
      created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    sheetTitles: (created.sheets || []).map((s) => s.properties?.title || '').filter(Boolean),
  };

  try {
    const syncedAt = await writeDatabaseValues(
      meta.spreadsheetId,
      {
        ...initialDb,
        settings: {
          ...initialDb.settings,
          storageMode: 'google-oauth',
          googleSpreadsheetId: meta.spreadsheetId,
          googleSpreadsheetName: meta.title,
          lastSyncedAt: new Date().toISOString(),
        },
      },
      { skipClear: true }
    );
    return { metadata: meta, syncedAt };
  } catch (err) {
    return {
      metadata: meta,
      syncedAt: null,
      writeError:
        err instanceof Error
          ? err.message
          : 'Spreadsheet was created, but writing initial workspace rows failed.',
    };
  }
}

async function writeDatabaseValues(
  spreadsheetId: string,
  db: MindSpaceDatabase,
  options: { skipClear?: boolean } = {}
): Promise<string> {
  const syncedAt = new Date().toISOString();
  const dbWithMeta: MindSpaceDatabase = {
    ...db,
    settings: {
      ...db.settings,
      lastSyncedAt: syncedAt,
    },
  };

  const tabDataMap: Record<MindSpaceSheetTab, any[]> = {
    BrainDump: dbWithMeta.brainDumps || [],
    Tasks: dbWithMeta.tasks || [],
    Subtasks: dbWithMeta.subtasks || [],
    Notes: dbWithMeta.notes || [],
    Ideas: dbWithMeta.ideas || [],
    Projects: dbWithMeta.projects || [],
    ProjectLinks: dbWithMeta.projectLinks || [],
    Reviews: dbWithMeta.reviews || [],
    AIHistory: dbWithMeta.aiConversations || [],
    Settings: [dbWithMeta.settings],
    ActivityLog: dbWithMeta.activityLogs || [],
    Goals: dbWithMeta.goals || [],
    Habits: dbWithMeta.habits || [],
    WorkLog: dbWithMeta.workItems || [],
  };

  if (!options.skipClear) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
      {
        method: 'POST',
        body: JSON.stringify({
          ranges: MINDSPACE_SHEET_TABS.map((tab) => escapeSheetRange(tab, 'A:E')),
        }),
      }
    );
  }

  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: MINDSPACE_SHEET_TABS.map((tab) => ({
          range: escapeSheetRange(tab, 'A1'),
          values: toSheetRows(tab, tabDataMap[tab]),
        })),
      }),
    }
  );

  return syncedAt;
}

export async function pushDatabaseToSpreadsheet(
  spreadsheetId: string,
  db: MindSpaceDatabase
): Promise<{ syncedAt: string; metadata: SpreadsheetMetadata }> {
  const metadata = await ensureMindSpaceTabs(spreadsheetId);
  const syncedAt = await writeDatabaseValues(spreadsheetId, db);
  return { syncedAt, metadata };
}

export async function pullDatabaseFromSpreadsheet(
  spreadsheetId: string,
  currentLocalDb: MindSpaceDatabase
): Promise<{ database: MindSpaceDatabase; metadata: SpreadsheetMetadata; foundMindSpaceTabs: number }> {
  const metadata = await getSpreadsheetMetadata(spreadsheetId);
  const existingTabs = MINDSPACE_SHEET_TABS.filter((tab) => metadata.sheetTitles.includes(tab));

  if (existingTabs.length === 0) {
    return {
      database: currentLocalDb,
      metadata,
      foundMindSpaceTabs: 0,
    };
  }

  const rangeParams = existingTabs
    .map((tab) => `ranges=${encodeURIComponent(escapeSheetRange(tab, 'A2:E'))}`)
    .join('&');

  const res = await googleApiFetch<{
    valueRanges?: Array<{ range?: string; values?: string[][] }>;
  }>(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet?${rangeParams}`);

  const parsedTabs: Partial<Record<MindSpaceSheetTab, any[]>> = {};
  (res.valueRanges || []).forEach((vr, idx) => {
    const tab = existingTabs[idx];
    if (!tab) return;
    const rows = vr.values || [];
    const items: any[] = [];
    for (const row of rows) {
      const payload = row?.[3];
      if (!payload) continue;
      try {
        items.push(JSON.parse(payload));
      } catch {
        // skip malformed rows
      }
    }
    parsedTabs[tab] = items;
  });

  const remoteSettings = parsedTabs.Settings?.[0];
  const syncedAt = new Date().toISOString();

  const merged: MindSpaceDatabase = {
    brainDumps: parsedTabs.BrainDump ?? currentLocalDb.brainDumps,
    tasks: parsedTabs.Tasks ?? currentLocalDb.tasks,
    subtasks: parsedTabs.Subtasks ?? currentLocalDb.subtasks,
    notes: parsedTabs.Notes ?? currentLocalDb.notes,
    ideas: parsedTabs.Ideas ?? currentLocalDb.ideas,
    projects: parsedTabs.Projects ?? currentLocalDb.projects,
    projectLinks: parsedTabs.ProjectLinks ?? currentLocalDb.projectLinks,
    reviews: parsedTabs.Reviews ?? currentLocalDb.reviews,
    aiConversations: parsedTabs.AIHistory ?? currentLocalDb.aiConversations,
    activityLogs: parsedTabs.ActivityLog ?? currentLocalDb.activityLogs,
    goals: parsedTabs.Goals ?? currentLocalDb.goals ?? [],
    habits: parsedTabs.Habits ?? currentLocalDb.habits ?? [],
    workItems: parsedTabs.WorkLog ?? currentLocalDb.workItems ?? [],
    settings: {
      ...currentLocalDb.settings,
      ...(remoteSettings || {}),
      storageMode: 'google-oauth',
      googleSpreadsheetId: metadata.spreadsheetId,
      googleSpreadsheetName: metadata.title,
      lastSyncedAt: syncedAt,
    },
  };

  return {
    database: merged,
    metadata,
    foundMindSpaceTabs: existingTabs.length,
  };
}
