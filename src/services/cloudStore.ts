import type { User } from 'firebase/auth';
import { collection, doc, onSnapshot, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import type { MindSpaceDatabase, Settings } from '../types/mindspace';
import {
  buildPayloads,
  ensureCloudUserProfile,
  rawToDatabase,
  RawWorkspace,
  safeId,
  SYNC_COLLECTIONS,
  SyncCollection,
} from './cloudSyncService';
import { clearDeviceRecords, createEmptyDatabase, readDeviceRecords, setRecordStore } from './dataService';
import { firestoreDb } from './firebaseClient';

type Rec = { id: string; updatedAt?: string };
export type IdSets = Partial<Record<SyncCollection, Set<string>>>;

const RECORD_COLLECTIONS = SYNC_COLLECTIONS.filter((c) => c !== 'settings');
const SYNCED_SETTINGS = ['userName', 'theme', 'onboardingCompleted', 'dayReportTime', 'dashboardWidgets'] as const;
const ms = (iso?: string | null) => Date.parse(iso || '') || 0;
const list = (db: MindSpaceDatabase, c: SyncCollection) => ((db as any)[c] || []) as Rec[];

/** Records to write and ids to delete to turn `prev` into `next`. */
export function diffWorkspace(prev: MindSpaceDatabase, next: MindSpaceDatabase): { upload: IdSets; remove: IdSets } {
  const upload: IdSets = {};
  const remove: IdSets = {};
  for (const c of RECORD_COLLECTIONS) {
    const before = new Map(list(prev, c).map((r) => [r.id, JSON.stringify(r)]));
    const after = list(next, c);
    const afterIds = new Set(after.map((r) => r.id));
    const up = new Set(after.filter((r) => before.get(r.id) !== JSON.stringify(r)).map((r) => r.id));
    const rm = new Set([...before.keys()].filter((id) => !afterIds.has(id)));
    if (up.size) upload[c] = up;
    if (rm.size) remove[c] = rm;
  }
  if (SYNCED_SETTINGS.some((k) => JSON.stringify(prev.settings[k]) !== JSON.stringify(next.settings[k]))) {
    upload.settings = new Set(['settings_default']);
  }
  return { upload, remove };
}

/** Cloud copy plus this device's records: missing ones are added, newer ones replace the cloud version. */
export function withDeviceRecords(cloud: MindSpaceDatabase, device: MindSpaceDatabase): MindSpaceDatabase {
  const out = structuredClone(cloud);
  for (const c of RECORD_COLLECTIONS) {
    const byId = new Map(list(out, c).map((r, i) => [r.id, i]));
    const target = list(out, c);
    for (const rec of list(device, c)) {
      const i = byId.get(rec.id);
      if (i === undefined) target.push(rec);
      else if (ms(rec.updatedAt) > ms(target[i].updatedAt)) target[i] = rec;
    }
  }
  return out;
}

const hasRecords = (db: MindSpaceDatabase) => RECORD_COLLECTIONS.some((c) => list(db, c).length > 0);

/**
 * Makes Firestore the store for all records while signed in to Cloud mode.
 * Reads come from Firestore's live view (served from its offline cache when offline);
 * writes go straight to Firestore, which queues them offline and syncs every device.
 */
export function startCloudStore(
  user: User,
  opts: { onChange: () => void; onError: (err: unknown) => void }
): () => void {
  const uid = safeId(user.uid, 'user');
  const raw: Partial<Record<SyncCollection, Map<string, any>>> = {};
  const fromServer = new Set<SyncCollection>();
  const created = new Set<string>();
  let records: MindSpaceDatabase = createEmptyDatabase();
  let installed = false;
  let moved = false;
  let stopped = false;

  const cloudSettings = () => raw.settings?.get('settings_default');

  const read = (localSettings: Settings): MindSpaceDatabase => {
    const settings = { ...localSettings };
    const cs = cloudSettings();
    if (cs) for (const k of SYNCED_SETTINGS) if (cs[k] !== undefined) (settings as any)[k] = cs[k];
    // Callers mutate what they read; hand out a copy so diffs see their changes.
    return { ...structuredClone(records), settings };
  };

  const commit = async (db: MindSpaceDatabase, upload: IdSets, remove: IdSets) => {
    const payloads = buildPayloads(db, uid, new Date().toISOString());
    const batch = writeBatch(firestoreDb);
    let count = 0;
    const batches: ReturnType<typeof writeBatch>[] = [batch];
    const current = () => batches[batches.length - 1];
    const bump = () => {
      if (++count % 400 === 0) batches.push(writeBatch(firestoreDb));
    };
    for (const c of SYNC_COLLECTIONS) {
      for (const item of payloads[c] || []) {
        if (!upload[c]?.has(item.id)) continue;
        const ref = doc(firestoreDb, 'users', uid, c, item.id);
        const key = `${c}/${item.id}`;
        if (raw[c]?.get(item.id)?.createdAt || created.has(key)) {
          current().update(ref, { ...item.payload, updatedAt: serverTimestamp() });
        } else {
          current().set(ref, { ...item.payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
          created.add(key);
        }
        bump();
      }
      for (const id of remove[c] || []) {
        current().delete(doc(firestoreDb, 'users', uid, c, id));
        created.delete(`${c}/${id}`);
        bump();
      }
    }
    if (count === 0) return;
    // Firestore applies each batch to its offline cache at once and queues it for the server.
    await Promise.all(batches.map((b) => b.commit()));
  };

  const write = (next: MindSpaceDatabase) => {
    const { upload, remove } = diffWorkspace(read(next.settings), next);
    if (!cloudSettings()) upload.settings = new Set(['settings_default']);
    records = structuredClone(next);
    commit(next, upload, remove).catch(opts.onError);
  };

  // One-time move of records this device saved on its own (guest use, older app versions) into the cloud.
  const moveDeviceRecords = async () => {
    const device = readDeviceRecords();
    if (!hasRecords(device)) return;
    const cloud = read(device.settings);
    const target = withDeviceRecords(cloud, device);
    const { upload } = diffWorkspace(cloud, target);
    if (!cloudSettings()) upload.settings = new Set(['settings_default']);
    records = target;
    opts.onChange();
    await commit(target, upload, {}); // waits for the server, so the device copy is only dropped once it's safe
    clearDeviceRecords();
  };

  ensureCloudUserProfile(user).catch(() => {
    // Retried next time the store starts; existing accounts already have a profile.
  });

  const apply = (c: SyncCollection, docs: Map<string, any>, confirmed: boolean) => {
    if (stopped) return;
    raw[c] = docs;
    if (confirmed) fromServer.add(c);
    if (!SYNC_COLLECTIONS.every((k) => raw[k])) return;
    const lists = Object.fromEntries(SYNC_COLLECTIONS.map((k) => [k, [...raw[k]!.values()]])) as RawWorkspace;
    records = rawToDatabase(lists, user, createEmptyDatabase().settings);
    if (!installed) {
      installed = true;
      setRecordStore({ read, write });
    }
    opts.onChange();
    // Only compare against the device's copy once the server has confirmed what the cloud holds.
    if (!moved && SYNC_COLLECTIONS.every((k) => fromServer.has(k))) {
      moved = true;
      moveDeviceRecords().catch((err) => {
        moved = false;
        opts.onError(err);
      });
    }
  };

  const unsubs = SYNC_COLLECTIONS.map((c) =>
    onSnapshot(
      query(collection(firestoreDb, 'users', uid, c), where('ownerId', '==', uid)),
      { includeMetadataChanges: true },
      (snap) =>
        apply(c, new Map(snap.docs.map((d) => [d.id, d.data({ serverTimestamps: 'estimate' })])), !snap.metadata.fromCache),
      (err) => {
        // ponytail: if the workItems rules aren't deployed yet, load everything else instead of nothing; remove once rules are live everywhere.
        if (c === 'workItems' && (err as { code?: string })?.code === 'permission-denied') return apply(c, new Map(), true);
        opts.onError(err);
      }
    )
  );

  return () => {
    stopped = true;
    unsubs.forEach((u) => u());
    if (installed) setRecordStore(null);
  };
}
