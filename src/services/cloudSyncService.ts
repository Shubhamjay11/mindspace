import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ActivityLog,
  AIConversation,
  BrainDump,
  Goal,
  Habit,
  Idea,
  MindSpaceDatabase,
  Note,
  Project,
  ProjectLink,
  Review,
  Settings,
  Subtask,
  Task,
} from '../types/mindspace';
import { createEmptyDatabase } from './dataService';
import {
  firebaseAuth,
  firestoreDb,
  handleFirestoreError,
  OperationType,
} from './firebaseClient';

// ------------------------------------------------------------------
// Email & Password Auth Helpers (Open to All Users)
// ------------------------------------------------------------------

function mapEmailAuthError(err: any, fallback: string): Error {
  const code = String(err?.code || '');
  if (code === 'auth/operation-not-allowed') {
    return new Error(
      'Email/Password sign-in is not turned on yet in Firebase Console (Authentication → Sign-in method → Enable Email/Password). Meanwhile, you can use MindSpace locally or sync via Apps Script URL.'
    );
  }
  if (code === 'auth/email-already-in-use') {
    return new Error('An account with this email already exists. Switch to Sign In instead.');
  }
  if (code === 'auth/invalid-email') {
    return new Error('Please enter a valid email address.');
  }
  if (code === 'auth/weak-password') {
    return new Error('Choose a stronger password (at least 6 characters).');
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return new Error('Incorrect email or password. Try again or reset your password.');
  }
  if (code === 'auth/too-many-requests') {
    return new Error('Too many attempts. Wait a minute and try again.');
  }
  return new Error(err?.message || fallback);
}

export async function signUpWithEmailPassword(
  email: string,
  password: string,
  displayName: string
): Promise<{ user: User; verificationSent: boolean }> {
  try {
    const cleanEmail = email.trim();
    const cleanName = displayName.trim().slice(0, 100) || cleanEmail.split('@')[0] || 'MindSpace User';
    const cred = await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
    await updateProfile(cred.user, { displayName: cleanName });
    let verificationSent = false;
    try {
      await sendEmailVerification(cred.user);
      verificationSent = true;
    } catch {
      verificationSent = false;
    }
    return { user: cred.user, verificationSent };
  } catch (err) {
    throw mapEmailAuthError(err, 'Unable to create account.');
  }
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<User> {
  try {
    const cred = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
    return cred.user;
  } catch (err) {
    throw mapEmailAuthError(err, 'Unable to sign in.');
  }
}

export async function resendVerificationEmailForCurrentUser(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Sign in first to send a verification email.');
  try {
    await sendEmailVerification(user);
  } catch (err) {
    throw mapEmailAuthError(err, 'Could not resend verification email.');
  }
}

export async function sendPasswordResetForEmail(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(firebaseAuth, email.trim());
  } catch (err) {
    throw mapEmailAuthError(err, 'Could not send password reset email.');
  }
}

export async function refreshEmailVerificationStatus(): Promise<User | null> {
  const user = firebaseAuth.currentUser;
  if (!user) return null;
  await user.reload();
  await user.getIdToken(true);
  return firebaseAuth.currentUser;
}

// ------------------------------------------------------------------
// Defensive Sanitization Helpers (Matches firebase-blueprint.json & firestore.rules)
// ------------------------------------------------------------------

function safeId(raw: string, fallbackPrefix: string): string {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}_${Date.now()}`;
}

function safeStr(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.slice(0, maxLen) : '';
}

function safeNonEmptyStr(val: unknown, maxLen: number, fallback: string): string {
  const s = typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
  return s.length > 0 ? s : fallback.slice(0, maxLen);
}

function safeStrList(val: unknown, maxCount: number, itemMaxLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string')
    .slice(0, maxCount)
    .map((item) => item.slice(0, itemMaxLen));
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

function isoOrEmpty(val: unknown): string {
  return safeStr(val, 64);
}

function timestampToIso(val: unknown, fallbackIso: string): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) return val;
  return fallbackIso;
}

// ------------------------------------------------------------------
// Firestore User Master Document & Subcollection Sync
// ------------------------------------------------------------------

export async function ensureCloudUserProfile(user: User, displayNameFallback?: string): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(firestoreDb, 'users', user.uid);
  const safeUid = safeId(user.uid, 'user');
  const displayName = safeNonEmptyStr(
    user.displayName || displayNameFallback || user.email?.split('@')[0],
    100,
    'MindSpace User'
  );
  const email = safeNonEmptyStr(user.email, 254, 'user@mindspace.app');

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: safeUid,
        email,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email,
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, snapSafeOp(err), path);
  }
}

function snapSafeOp(err: unknown): OperationType {
  const msg = err instanceof Error ? err.message : String(err);
  return /not-found|no document/i.test(msg) ? OperationType.CREATE : OperationType.WRITE;
}

type DocRecordMap = Record<string, { existingCreatedAt: unknown }>;

async function fetchExistingMetaMap(userId: string, subcollectionName: string): Promise<DocRecordMap> {
  const path = `users/${userId}/${subcollectionName}`;
  try {
    const q = query(
      collection(firestoreDb, 'users', userId, subcollectionName),
      where('ownerId', '==', userId)
    );
    const snap = await getDocs(q);
    const map: DocRecordMap = {};
    snap.forEach((docSnap) => {
      map[docSnap.id] = { existingCreatedAt: docSnap.data()?.createdAt };
    });
    return map;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function syncCollectionDocs(
  userId: string,
  subcollectionName: string,
  items: { id: string; payload: Record<string, unknown> }[]
): Promise<void> {
  const existingMap = await fetchExistingMetaMap(userId, subcollectionName);
  const targetIds = new Set(items.map((item) => item.id));
  const toDelete = Object.keys(existingMap).filter((id) => !targetIds.has(id));

  const ops: Array<() => void> = [];
  let batch = writeBatch(firestoreDb);
  let count = 0;

  const commitBatchIfNeeded = async (force = false) => {
    if (count >= 380 || (force && count > 0)) {
      const path = `users/${userId}/${subcollectionName}`;
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
      batch = writeBatch(firestoreDb);
      count = 0;
    }
  };

  for (const item of items) {
    const docRef = doc(firestoreDb, 'users', userId, subcollectionName, item.id);
    const prev = existingMap[item.id];
    if (prev && prev.existingCreatedAt) {
      batch.update(docRef, {
        ...item.payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(docRef, {
        ...item.payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    count++;
    await commitBatchIfNeeded(false);
  }

  for (const delId of toDelete) {
    const docRef = doc(firestoreDb, 'users', userId, subcollectionName, delId);
    batch.delete(docRef);
    count++;
    await commitBatchIfNeeded(false);
  }

  void ops;
  await commitBatchIfNeeded(true);
}

export async function pushWorkspaceToFirestore(
  user: User,
  db: MindSpaceDatabase
): Promise<string> {
  if (!user.emailVerified) {
    throw new Error('Verify your email address first before syncing to Cloud Firestore.');
  }
  const uid = safeId(user.uid, 'user');
  const syncedAt = new Date().toISOString();

  await ensureCloudUserProfile(user, db.settings.userName);

  // 1. Settings
  const settingPayload: Record<string, unknown> = {
    id: 'settings_default',
    ownerId: uid,
    userName: safeStr(db.settings.userName, 100),
    theme: db.settings.theme === 'dark' ? 'dark' : 'light',
    onboardingCompleted: Boolean(db.settings.onboardingCompleted),
    lastSyncedAt: syncedAt,
    dayReportTime: /^\d{2}:\d{2}$/.test(db.settings.dayReportTime || '') ? db.settings.dayReportTime : '21:00',
    dashboardWidgets: {
      showQuickCapture: Boolean(db.settings.dashboardWidgets?.showQuickCapture ?? true),
      showTodaysFocus: Boolean(db.settings.dashboardWidgets?.showTodaysFocus ?? true),
      showTaskOverview: Boolean(db.settings.dashboardWidgets?.showTaskOverview ?? true),
      showActiveProjects: Boolean(db.settings.dashboardWidgets?.showActiveProjects ?? true),
      showAIInsights: Boolean(db.settings.dashboardWidgets?.showAIInsights ?? true),
      showRecentActivity: Boolean(db.settings.dashboardWidgets?.showRecentActivity ?? true),
    },
  };
  await syncCollectionDocs(uid, 'settings', [{ id: 'settings_default', payload: settingPayload }]);

  // 2. Projects
  await syncCollectionDocs(
    uid,
    'projects',
    db.projects.map((p) => {
      const id = safeId(p.id, 'proj');
      const validStatus = ['Active', 'On Hold', 'Completed', 'Archived'].includes(p.status)
        ? p.status
        : 'Active';
      return {
        id,
        payload: {
          id,
          ownerId: uid,
          name: safeNonEmptyStr(p.name, 200, 'Untitled Project'),
          description: safeStr(p.description, 4000),
          status: validStatus,
          startDate: isoOrEmpty(p.startDate),
          targetDate: isoOrEmpty(p.targetDate),
          tags: safeStrList(p.tags, 20, 64),
          milestones: Array.isArray(p.milestones)
            ? p.milestones.slice(0, 50).map((m) => ({
                id: safeId(m.id, 'ms'),
                title: safeStr(m.title, 200),
                targetDate: m.targetDate ?? '',
                completed: Boolean(m.completed),
              }))
            : [],
          lastReviewedAt: isoOrEmpty(p.lastReviewedAt),
          aiSummary: safeStr(p.aiSummary, 4000),
          goalId: safeStr(p.goalId, 128),
          recordCreatedAt: isoOrEmpty(p.createdAt),
          recordUpdatedAt: isoOrEmpty(p.updatedAt),
          archived: Boolean(p.archived),
        },
      };
    })
  );

  // 3. Tasks
  await syncCollectionDocs(
    uid,
    'tasks',
    db.tasks.map((t) => {
      const id = safeId(t.id, 'task');
      const priority = ['High', 'Medium', 'Low'].includes(t.priority) ? t.priority : 'Medium';
      const status = ['To Do', 'In Progress', 'Done', 'Someday', 'Waiting For'].includes(t.status)
        ? t.status
        : 'To Do';
      return {
        id,
        payload: {
          id,
          ownerId: uid,
          title: safeNonEmptyStr(t.title, 300, 'Untitled Task'),
          description: safeStr(t.description, 5000),
          priority,
          status,
          dueDate: isoOrEmpty(t.dueDate),
          reminderAt: isoOrEmpty(t.reminderAt),
          projectId: safeStr(t.projectId, 128),
          tags: safeStrList(t.tags, 20, 64),
          estimatedMinutes: t.estimatedMinutes === null ? -1 : clampNum(t.estimatedMinutes, -1, 10080, -1),
          scheduledBlock: safeStr(t.scheduledBlock, 32),
          postponeCount: clampNum(t.postponeCount, 0, 10000, 0),
          completedAt: isoOrEmpty(t.completedAt),
          sourceBrainDumpId: safeStr(t.sourceBrainDumpId, 128),
          isFocusToday: Boolean(t.isFocusToday),
          recordCreatedAt: isoOrEmpty(t.createdAt),
          recordUpdatedAt: isoOrEmpty(t.updatedAt),
          archived: Boolean(t.archived),
        },
      };
    })
  );

  // 4. Subtasks
  await syncCollectionDocs(
    uid,
    'subtasks',
    db.subtasks.map((s) => {
      const id = safeId(s.id, 'sub');
      return {
        id,
        payload: {
          id,
          ownerId: uid,
          taskId: safeNonEmptyStr(s.taskId, 128, 'task_unknown'),
          title: safeNonEmptyStr(s.title, 300, 'Subtask'),
          completed: Boolean(s.completed),
          order: clampNum(s.order, 0, 1000, 0),
          recordCreatedAt: isoOrEmpty(s.createdAt),
          recordUpdatedAt: isoOrEmpty(s.updatedAt),
          archived: Boolean(s.archived),
        },
      };
    })
  );

  // 5. Notes
  await syncCollectionDocs(
    uid,
    'notes',
    db.notes.map((n) => {
      const id = safeId(n.id, 'note');
      return {
        id,
        payload: {
          id,
          ownerId: uid,
          title: safeNonEmptyStr(n.title, 300, 'Untitled Note'),
          content: safeStr(n.content, 50000),
          tags: safeStrList(n.tags, 20, 64),
          pinned: Boolean(n.pinned),
          projectId: safeStr(n.projectId, 128),
          isJournalEntry: Boolean(n.isJournalEntry),
          journalDate: isoOrEmpty(n.journalDate),
          aiSummary: safeStr(n.aiSummary, 4000),
          aiKeyPoints: safeStrList(n.aiKeyPoints, 20, 500),
          recordCreatedAt: isoOrEmpty(n.createdAt),
          recordUpdatedAt: isoOrEmpty(n.updatedAt),
          archived: Boolean(n.archived),
        },
      };
    })
  );

  // 6. Ideas
  await syncCollectionDocs(
    uid,
    'ideas',
    db.ideas.map((i) => {
      const id = safeId(i.id, 'idea');
      const status = ['Captured', 'Exploring', 'Validated', 'Building', 'Archived'].includes(i.status)
        ? i.status
        : 'Captured';
      return {
        id,
        payload: {
          id,
          ownerId: uid,
          title: safeNonEmptyStr(i.title, 300, 'Untitled Idea'),
          description: safeStr(i.description, 5000),
          problemStatement: safeStr(i.problemStatement, 5000),
          proposedSolution: safeStr(i.proposedSolution, 5000),
          supportingLinks: safeStrList(i.supportingLinks, 20, 1000),
          tags: safeStrList(i.tags, 20, 64),
          status,
          projectId: safeStr(i.projectId, 128),
          aiExpansion: safeStr(i.aiExpansion, 10000),
          recordCreatedAt: isoOrEmpty(i.createdAt),
          recordUpdatedAt: isoOrEmpty(i.updatedAt),
          archived: Boolean(i.archived),
        },
      };
    })
  );

  // 7. Brain Dumps
  await syncCollectionDocs(
    uid,
    'brainDumps',
    db.brainDumps.map((b) => {
      const id = safeId(b.id, 'dump');
      return {
        id,
        payload: {
          id,
          ownerId: uid,
          content: safeNonEmptyStr(b.content, 50000, 'Captured thought'),
          urls: safeStrList(b.urls, 20, 1000),
          attachments: Array.isArray(b.attachments)
            ? b.attachments.slice(0, 20).map((a) => ({
                id: safeId(a.id, 'att'),
                name: safeStr(a.name, 200),
                type: a.type === 'file' ? 'file' : 'link',
                url: safeStr(a.url, 2000),
                sizeLabel: safeStr(a.sizeLabel, 40),
              }))
            : [],
          organised: Boolean(b.organised),
          sourceVoice: Boolean(b.sourceVoice),
          // Pending suggestions, stored as plain JSON maps (Firestore rejects undefined).
          suggestions: Array.isArray(b.suggestions) ? b.suggestions.slice(0, 30).map((it) => JSON.parse(JSON.stringify(it))) : [],
          aiSummary: safeStr(b.aiSummary, 1000),
          recordCreatedAt: isoOrEmpty(b.createdAt),
          recordUpdatedAt: isoOrEmpty(b.updatedAt),
          archived: Boolean(b.archived),
        },
      };
    })
  );

  // 8. Project Links
  await syncCollectionDocs(
    uid,
    'projectLinks',
    db.projectLinks.map((l) => {
      const id = safeId(l.id, 'plink');
      const targetType = ['task', 'note', 'idea', 'resource'].includes(l.targetType)
        ? l.targetType
        : 'resource';
      return {
        id,
        payload: {
          id,
          ownerId: uid,
          projectId: safeNonEmptyStr(l.projectId, 128, 'proj_unknown'),
          targetType,
          targetId: safeNonEmptyStr(l.targetId, 128, 'target_unknown'),
          label: safeStr(l.label, 300),
          url: safeStr(l.url, 2000),
          recordCreatedAt: isoOrEmpty(l.createdAt),
          recordUpdatedAt: isoOrEmpty(l.updatedAt),
          archived: Boolean(l.archived),
        },
      };
    })
  );

  // 9. Reviews
  await syncCollectionDocs(
    uid,
    'reviews',
    db.reviews.map((r) => {
      const id = safeId(r.id, 'rev');
      return {
        id,
        payload: {
          id,
          ownerId: uid,
          type: r.type === 'weekly' ? 'weekly' : 'daily',
          dateKey: safeNonEmptyStr(r.dateKey, 32, syncedAt.slice(0, 10)),
          reflection: safeStr(r.reflection, 10000),
          aiSummary: safeStr(r.aiSummary, 10000),
          keyAccomplishments: safeStrList(r.keyAccomplishments, 20, 500),
          attentionAreas: safeStrList(r.attentionAreas, 20, 500),
          nextSuggestions: safeStrList(r.nextSuggestions, 20, 500),
          statsSnapshot: {
            completedCount: clampNum(r.statsSnapshot?.completedCount, 0, 100000, 0),
            pendingCount: clampNum(r.statsSnapshot?.pendingCount, 0, 100000, 0),
            overdueCount: clampNum(r.statsSnapshot?.overdueCount, 0, 100000, 0),
            ideasCaptured: clampNum(r.statsSnapshot?.ideasCaptured, 0, 100000, 0),
          },
          goalStatuses: Array.isArray(r.goalStatuses)
            ? r.goalStatuses.slice(0, 20).map((g) => ({
                goalId: safeStr(g.goalId, 128),
                name: safeStr(g.name, 200),
                status: ['on track', 'behind', 'no activity'].includes(g.status) ? g.status : 'no activity',
                reason: safeStr(g.reason, 500),
              }))
            : [],
          recordCreatedAt: isoOrEmpty(r.createdAt),
          recordUpdatedAt: isoOrEmpty(r.updatedAt),
          archived: Boolean(r.archived),
        },
      };
    })
  );

  // 10. AI Conversations
  await syncCollectionDocs(
    uid,
    'aiConversations',
    db.aiConversations.map((c) => {
      const id = safeId(c.id, 'conv');
      return {
        id,
        payload: {
          id,
          ownerId: uid,
          title: safeNonEmptyStr(c.title, 300, 'Conversation'),
          messages: Array.isArray(c.messages)
            ? c.messages.slice(-100).map((m) => ({
                id: safeId(m.id, 'msg'),
                conversationId: id,
                role: m.role === 'user' ? 'user' : 'assistant',
                content: safeStr(m.content, 10000),
                createdAt: isoOrEmpty(m.createdAt),
              }))
            : [],
          recordCreatedAt: isoOrEmpty(c.createdAt),
          recordUpdatedAt: isoOrEmpty(c.updatedAt),
          archived: Boolean(c.archived),
        },
      };
    })
  );

  // Goals
  await syncCollectionDocs(
    uid,
    'goals',
    (db.goals || []).map((g) => {
      const id = safeId(g.id, 'goal');
      return {
        id,
        payload: {
          id,
          ownerId: uid,
          name: safeNonEmptyStr(g.name, 200, 'Goal'),
          why: safeStr(g.why, 2000),
          targetDate: isoOrEmpty(g.targetDate),
          status: g.status === 'Done' ? 'Done' : 'Active',
          recordCreatedAt: isoOrEmpty(g.createdAt),
          recordUpdatedAt: isoOrEmpty(g.updatedAt),
          archived: Boolean(g.archived),
        },
      };
    })
  );

  // Habits
  await syncCollectionDocs(
    uid,
    'habits',
    (db.habits || []).map((h) => {
      const id = safeId(h.id, 'habit');
      return {
        id,
        payload: {
          id,
          ownerId: uid,
          name: safeNonEmptyStr(h.name, 200, 'Habit'),
          timesPerWeek: clampNum(h.timesPerWeek, 1, 7, 7),
          goalId: safeStr(h.goalId, 128),
          checkins: safeStrList(h.checkins, 1000, 10),
          recordCreatedAt: isoOrEmpty(h.createdAt),
          recordUpdatedAt: isoOrEmpty(h.updatedAt),
          archived: Boolean(h.archived),
        },
      };
    })
  );

  // 11. Activity Logs (cap recent 60)
  await syncCollectionDocs(
    uid,
    'activityLogs',
    db.activityLogs.slice(0, 60).map((a) => {
      const id = safeId(a.id, 'act');
      const action = ['created', 'updated', 'completed', 'deleted', 'archived', 'organised', 'converted'].includes(a.action)
        ? a.action
        : 'updated';
      return {
        id,
        payload: {
          id,
          ownerId: uid,
          action,
          entityType: safeNonEmptyStr(a.entityType, 32, 'task'),
          entityId: safeNonEmptyStr(a.entityId, 128, 'entity'),
          entityTitle: safeStr(a.entityTitle, 200),
          timestamp: safeNonEmptyStr(a.timestamp, 64, syncedAt),
        },
      };
    })
  );

  return syncedAt;
}

async function fetchSubcollectionDocs<T>(
  userId: string,
  subcollectionName: string
): Promise<T[]> {
  const path = `users/${userId}/${subcollectionName}`;
  try {
    const q = query(
      collection(firestoreDb, 'users', userId, subcollectionName),
      where('ownerId', '==', userId)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function pullWorkspaceFromFirestore(
  user: User,
  localFallbackSettings: Settings
): Promise<{ database: MindSpaceDatabase; hasRemoteData: boolean }> {
  if (!user.emailVerified) {
    throw new Error('Verify your email address first before loading from Cloud Firestore.');
  }
  const uid = safeId(user.uid, 'user');
  const nowIso = new Date().toISOString();

  const [
    settingsDocs,
    projectsRaw,
    tasksRaw,
    subtasksRaw,
    notesRaw,
    ideasRaw,
    dumpsRaw,
    linksRaw,
    reviewsRaw,
    convRaw,
    logsRaw,
    goalsRaw,
    habitsRaw,
  ] = await Promise.all([
    fetchSubcollectionDocs<any>(uid, 'settings'),
    fetchSubcollectionDocs<any>(uid, 'projects'),
    fetchSubcollectionDocs<any>(uid, 'tasks'),
    fetchSubcollectionDocs<any>(uid, 'subtasks'),
    fetchSubcollectionDocs<any>(uid, 'notes'),
    fetchSubcollectionDocs<any>(uid, 'ideas'),
    fetchSubcollectionDocs<any>(uid, 'brainDumps'),
    fetchSubcollectionDocs<any>(uid, 'projectLinks'),
    fetchSubcollectionDocs<any>(uid, 'reviews'),
    fetchSubcollectionDocs<any>(uid, 'aiConversations'),
    fetchSubcollectionDocs<any>(uid, 'activityLogs'),
    fetchSubcollectionDocs<any>(uid, 'goals'),
    fetchSubcollectionDocs<any>(uid, 'habits'),
  ]);

  const hasRemoteData =
    settingsDocs.length > 0 ||
    projectsRaw.length > 0 ||
    tasksRaw.length > 0 ||
    notesRaw.length > 0 ||
    ideasRaw.length > 0 ||
    dumpsRaw.length > 0;

  if (!hasRemoteData) {
    return { database: createEmptyDatabase(localFallbackSettings), hasRemoteData: false };
  }

  const remoteSettings = settingsDocs[0];
  const mergedSettings: Settings = {
    ...localFallbackSettings,
    userName: remoteSettings?.userName || user.displayName || localFallbackSettings.userName,
    theme: remoteSettings?.theme === 'dark' ? 'dark' : 'light',
    storageMode: 'cloud',
    onboardingCompleted: true,
    lastSyncedAt: remoteSettings?.lastSyncedAt || nowIso,
    dashboardWidgets: remoteSettings?.dashboardWidgets || localFallbackSettings.dashboardWidgets,
    dayReportTime: remoteSettings?.dayReportTime || localFallbackSettings.dayReportTime,
    updatedAt: nowIso,
  };

  const projects: Project[] = projectsRaw.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description || '',
    status: p.status || 'Active',
    startDate: p.startDate || null,
    targetDate: p.targetDate || null,
    tags: Array.isArray(p.tags) ? p.tags : [],
    milestones: Array.isArray(p.milestones)
      ? p.milestones.map((m: any) => ({
          id: m.id,
          title: m.title,
          targetDate: m.targetDate || null,
          completed: Boolean(m.completed),
        }))
      : [],
    lastReviewedAt: p.lastReviewedAt || null,
    goalId: p.goalId || null,
    aiSummary: p.aiSummary || undefined,
    createdAt: p.recordCreatedAt || timestampToIso(p.createdAt, nowIso),
    updatedAt: p.recordUpdatedAt || timestampToIso(p.updatedAt, nowIso),
    archived: Boolean(p.archived),
  }));

  const tasks: Task[] = tasksRaw.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description || '',
    priority: t.priority || 'Medium',
    status: t.status || 'To Do',
    dueDate: t.dueDate || null,
    reminderAt: t.reminderAt || null,
    projectId: t.projectId || null,
    tags: Array.isArray(t.tags) ? t.tags : [],
    estimatedMinutes: typeof t.estimatedMinutes === 'number' && t.estimatedMinutes >= 0 ? t.estimatedMinutes : null,
    scheduledBlock: t.scheduledBlock || null,
    postponeCount: typeof t.postponeCount === 'number' ? t.postponeCount : 0,
    completedAt: t.completedAt || null,
    sourceBrainDumpId: t.sourceBrainDumpId || null,
    isFocusToday: Boolean(t.isFocusToday),
    createdAt: t.recordCreatedAt || timestampToIso(t.createdAt, nowIso),
    updatedAt: t.recordUpdatedAt || timestampToIso(t.updatedAt, nowIso),
    archived: Boolean(t.archived),
  }));

  const subtasks: Subtask[] = subtasksRaw.map((s) => ({
    id: s.id,
    taskId: s.taskId,
    title: s.title,
    completed: Boolean(s.completed),
    order: typeof s.order === 'number' ? s.order : 0,
    createdAt: s.recordCreatedAt || timestampToIso(s.createdAt, nowIso),
    updatedAt: s.recordUpdatedAt || timestampToIso(s.updatedAt, nowIso),
    archived: Boolean(s.archived),
  }));

  const notes: Note[] = notesRaw.map((n) => ({
    id: n.id,
    title: n.title,
    content: n.content || '',
    tags: Array.isArray(n.tags) ? n.tags : [],
    pinned: Boolean(n.pinned),
    projectId: n.projectId || null,
    isJournalEntry: Boolean(n.isJournalEntry),
    journalDate: n.journalDate || null,
    aiSummary: n.aiSummary || undefined,
    aiKeyPoints: Array.isArray(n.aiKeyPoints) && n.aiKeyPoints.length > 0 ? n.aiKeyPoints : undefined,
    createdAt: n.recordCreatedAt || timestampToIso(n.createdAt, nowIso),
    updatedAt: n.recordUpdatedAt || timestampToIso(n.updatedAt, nowIso),
    archived: Boolean(n.archived),
  }));

  const ideas: Idea[] = ideasRaw.map((i) => ({
    id: i.id,
    title: i.title,
    description: i.description || '',
    problemStatement: i.problemStatement || '',
    proposedSolution: i.proposedSolution || '',
    supportingLinks: Array.isArray(i.supportingLinks) ? i.supportingLinks : [],
    tags: Array.isArray(i.tags) ? i.tags : [],
    status: i.status || 'Captured',
    projectId: i.projectId || null,
    aiExpansion: i.aiExpansion || undefined,
    createdAt: i.recordCreatedAt || timestampToIso(i.createdAt, nowIso),
    updatedAt: i.recordUpdatedAt || timestampToIso(i.updatedAt, nowIso),
    archived: Boolean(i.archived),
  }));

  const brainDumps: BrainDump[] = dumpsRaw.map((b) => ({
    id: b.id,
    content: b.content || '',
    urls: Array.isArray(b.urls) ? b.urls : [],
    attachments: Array.isArray(b.attachments) ? b.attachments : [],
    organised: Boolean(b.organised),
    sourceVoice: Boolean(b.sourceVoice),
    suggestions: Array.isArray(b.suggestions) && b.suggestions.length > 0 ? b.suggestions : undefined,
    aiSummary: b.aiSummary || undefined,
    createdAt: b.recordCreatedAt || timestampToIso(b.createdAt, nowIso),
    updatedAt: b.recordUpdatedAt || timestampToIso(b.updatedAt, nowIso),
    archived: Boolean(b.archived),
  }));

  const projectLinks: ProjectLink[] = linksRaw.map((l) => ({
    id: l.id,
    projectId: l.projectId,
    targetType: l.targetType || 'resource',
    targetId: l.targetId,
    label: l.label || undefined,
    url: l.url || undefined,
    createdAt: l.recordCreatedAt || timestampToIso(l.createdAt, nowIso),
    updatedAt: l.recordUpdatedAt || timestampToIso(l.updatedAt, nowIso),
    archived: Boolean(l.archived),
  }));

  const reviews: Review[] = reviewsRaw.map((r) => ({
    id: r.id,
    type: r.type || 'daily',
    dateKey: r.dateKey,
    reflection: r.reflection || '',
    aiSummary: r.aiSummary || '',
    keyAccomplishments: Array.isArray(r.keyAccomplishments) ? r.keyAccomplishments : [],
    attentionAreas: Array.isArray(r.attentionAreas) ? r.attentionAreas : [],
    nextSuggestions: Array.isArray(r.nextSuggestions) ? r.nextSuggestions : [],
    statsSnapshot: r.statsSnapshot || {
      completedCount: 0,
      pendingCount: 0,
      overdueCount: 0,
      ideasCaptured: 0,
    },
    goalStatuses: Array.isArray(r.goalStatuses) ? r.goalStatuses : undefined,
    createdAt: r.recordCreatedAt || timestampToIso(r.createdAt, nowIso),
    updatedAt: r.recordUpdatedAt || timestampToIso(r.updatedAt, nowIso),
    archived: Boolean(r.archived),
  }));

  const aiConversations: AIConversation[] = convRaw.map((c) => ({
    id: c.id,
    title: c.title,
    messages: Array.isArray(c.messages) ? c.messages : [],
    createdAt: c.recordCreatedAt || timestampToIso(c.createdAt, nowIso),
    updatedAt: c.recordUpdatedAt || timestampToIso(c.updatedAt, nowIso),
    archived: Boolean(c.archived),
  }));

  const activityLogs: ActivityLog[] = logsRaw
    .map((a) => ({
      id: a.id,
      action: a.action,
      entityType: a.entityType,
      entityId: a.entityId,
      entityTitle: a.entityTitle,
      timestamp: a.timestamp,
    }))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const goals: Goal[] = goalsRaw.map((g) => ({
    id: g.id,
    name: g.name,
    why: g.why || '',
    targetDate: g.targetDate || null,
    status: g.status === 'Done' ? 'Done' : 'Active',
    createdAt: g.recordCreatedAt || timestampToIso(g.createdAt, nowIso),
    updatedAt: g.recordUpdatedAt || timestampToIso(g.updatedAt, nowIso),
    archived: Boolean(g.archived),
  }));

  const habits: Habit[] = habitsRaw.map((h) => ({
    id: h.id,
    name: h.name,
    timesPerWeek: Number(h.timesPerWeek) || 7,
    goalId: h.goalId || null,
    checkins: Array.isArray(h.checkins) ? h.checkins : [],
    createdAt: h.recordCreatedAt || timestampToIso(h.createdAt, nowIso),
    updatedAt: h.recordUpdatedAt || timestampToIso(h.updatedAt, nowIso),
    archived: Boolean(h.archived),
  }));

  return {
    hasRemoteData: true,
    database: {
      goals,
      habits,
      brainDumps,
      tasks,
      subtasks,
      notes,
      ideas,
      projects,
      projectLinks,
      reviews,
      aiConversations,
      settings: mergedSettings,
      activityLogs,
    },
  };
}
