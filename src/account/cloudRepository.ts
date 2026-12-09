import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getDocsFromServer,
  getFirestore,
  onSnapshot,
  runTransaction,
  writeBatch,
  type Firestore,
  type CollectionReference,
} from 'firebase/firestore';
import type { FirebaseApp } from 'firebase/app';
import { normalizeDocument } from '@/services';
import { DOCUMENT_VERSION, type NotickDocument } from '@/types';

type RecordReference = { hash: string; parts: number };
type Manifest = Record<string, RecordReference>;
export type CloudHead = { revision: string; manifest: Manifest };
type ActiveHead = CloudHead & { generation: string };
export type CloudConflict = CloudHead & { id: string; savedAt: number };

const PART_LENGTH = 160_000;
const encoder = new TextEncoder();
const hashPattern = /^[a-f0-9]{64}$/;

async function digest(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function payloadParts(payload: string) {
  const parts: string[] = [];
  for (let start = 0; start < payload.length;) {
    let end = Math.min(start + PART_LENGTH, payload.length);
    const boundary = payload.charCodeAt(end - 1);
    if (end < payload.length && boundary >= 0xd800 && boundary <= 0xdbff) end--;
    parts.push(payload.slice(start, end));
    start = end;
  }
  return parts;
}

function readHead(data: Record<string, unknown> | undefined): CloudHead | null {
  if (!data) return null;
  if (
    typeof data.revision !== 'string' ||
    !hashPattern.test(data.revision) ||
    typeof data.manifest !== 'string'
  )
    throw new Error('Invalid cloud workspace');
  const manifest: unknown = JSON.parse(data.manifest);
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error('Invalid cloud workspace manifest');
  }
  for (const [key, ref] of Object.entries(manifest)) {
    if (
      (key !== 'c:tags' && !/^[nftp]:.+/s.test(key)) ||
      !ref ||
      typeof ref !== 'object' ||
      !hashPattern.test(ref.hash) ||
      !Number.isSafeInteger(ref.parts) ||
      ref.parts < 1 ||
      ref.parts > 10_000
    )
      throw new Error('Invalid cloud page record');
  }
  return { revision: data.revision, manifest: manifest as Manifest };
}

function readActiveHead(data: Record<string, unknown> | undefined): ActiveHead | null {
  const head = readHead(data);
  if (!head) return null;
  if (typeof data?.generation !== 'string') throw new Error('Invalid cloud workspace generation');
  return { ...head, generation: data.generation };
}

export async function planWorkspace(workspace: NotickDocument) {
  const records = [
    ...Object.entries(workspace.notes).map(([id, note]) => ['n:' + id, note] as const),
    ...Object.entries(workspace.folders).map(([id, folder]) => ['f:' + id, folder] as const),
    ...Object.entries(workspace.templates ?? {}).map(
      ([id, template]) => ['p:' + id, template] as const,
    ),
    ...(Object.keys(workspace.tagColors ?? {}).length
      ? [['c:tags', workspace.tagColors] as const]
      : []),
    ...(workspace.trash ?? []).map(
      (entry) => [`t:${entry.target.kind}:${entry.target.id}`, entry] as const,
    ),
  ].sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));

  const payloads = new Map<string, string[]>();
  const entries = await Promise.all(
    records.map(async ([key, record]) => {
      const payload = JSON.stringify(record);
      const hash = await digest(payload);
      const parts = payloadParts(payload);
      payloads.set(hash, parts);
      return [key, { hash, parts: parts.length }] as const;
    }),
  );
  const manifest = Object.fromEntries(entries);
  const serialized = JSON.stringify(manifest);
  if (encoder.encode(serialized).byteLength >= 850_000)
    throw new Error('Cloud workspace manifest is too large');
  return { revision: await digest(serialized), manifest, payloads, serialized };
}

type CloudPlan = Awaited<ReturnType<typeof planWorkspace>>;

export function createCloudRepository(db: Firestore, uid: string) {
  const headRef = doc(db, 'users', uid, 'workspaces', 'v1');
  const records = collection(headRef, 'records');
  const conflicts = collection(headRef, 'conflicts');

  async function stage(target: CollectionReference, plan: CloudPlan, head: CloudHead | null) {
    const known = new Set(Object.values(head?.manifest ?? {}).map(({ hash }) => hash));
    let batch = writeBatch(db);
    let writes = 0;
    for (const [hash, parts] of plan.payloads) {
      if (known.has(hash)) continue;
      for (const [index, payload] of parts.entries()) {
        batch.set(doc(target, hash + '-' + index), { payload });
        if (++writes === 10) {
          await batch.commit();
          batch = writeBatch(db);
          writes = 0;
        }
      }
    }
    if (writes) await batch.commit();
  }

  return {
    async head() {
      return readActiveHead((await getDocFromServer(headRef)).data());
    },

    watch(onChange: () => void, onError: (error: unknown) => void) {
      return onSnapshot(
        headRef,
        { includeMetadataChanges: true },
        (snapshot) => {
          if (!snapshot.metadata.fromCache) onChange();
        },
        onError,
      );
    },

    async read(head: CloudHead | CloudConflict, cached?: CloudPlan) {
      const source = 'id' in head ? collection(doc(conflicts, head.id), 'records') : records;
      const entries = Object.entries(head.manifest);
      const notes: [string, unknown][] = [];
      const folders: [string, unknown][] = [];
      const trash: unknown[] = [];
      const templates: [string, unknown][] = [];
      let tagColors: unknown;
      for (let start = 0; start < entries.length; start += 24) {
        const batch = await Promise.all(
          entries.slice(start, start + 24).map(async ([key, ref]) => {
            let parts = cached?.payloads.get(ref.hash);
            if (!parts) {
              parts = [];
              for (let index = 0; index < ref.parts; index++) {
                const snapshot = await getDocFromServer(doc(source, ref.hash + '-' + index));
                const payload: unknown = snapshot.get('payload');
                if (typeof payload !== 'string') throw new Error('Cloud page record missing');
                parts.push(payload);
              }
            }
            const payload = parts.join('');
            if (parts.length !== ref.parts || (await digest(payload)) !== ref.hash)
              throw new Error('Cloud page record checksum mismatch');
            return [key, JSON.parse(payload)] as const;
          }),
        );
        for (const [key, entity] of batch) {
          if (key.startsWith('n:')) notes.push([key.slice(2), entity]);
          else if (key.startsWith('f:')) folders.push([key.slice(2), entity]);
          else if (key.startsWith('p:')) templates.push([key.slice(2), entity]);
          else if (key === 'c:tags') tagColors = entity;
          else trash.push(entity);
        }
      }
      const result = normalizeDocument({
        version: DOCUMENT_VERSION,
        notes: Object.fromEntries(notes),
        folders: Object.fromEntries(folders),
        trash,
        templates: Object.fromEntries(templates),
        tagColors,
      });
      if (!result) throw new Error('Invalid cloud workspace document');
      return result;
    },

    async publish(plan: CloudPlan, head: ActiveHead | null, active: () => boolean) {
      await stage(records, plan, head);
      const obsolete = new Map<string, number>();
      for (const { hash, parts } of Object.values(head?.manifest ?? {})) {
        if (!plan.payloads.has(hash)) obsolete.set(hash, parts);
      }
      return runTransaction(db, async (transaction) => {
        const current = readActiveHead((await transaction.get(headRef)).data());
        // A fresh generation prevents a staged writer from committing against a head
        // that changed and later returned to the same content.
        if (!active() || current?.generation !== head?.generation) return false;
        transaction.set(headRef, {
          revision: plan.revision,
          manifest: plan.serialized,
          generation: crypto.randomUUID(),
        });
        let remaining = 12;
        for (const [hash, parts] of obsolete) {
          if (parts > remaining) continue;
          for (let index = 0; index < parts; index++) {
            transaction.delete(doc(records, hash + '-' + index));
          }
          remaining -= parts;
          if (!remaining) break;
        }
        return true;
      });
    },

    async archive(plan: CloudPlan, head: ActiveHead, active: () => boolean) {
      const archive = doc(conflicts, plan.revision);
      const saved = await getDocFromServer(archive);
      if (!saved.exists()) await stage(collection(archive, 'records'), plan, null);
      return runTransaction(db, async (transaction) => {
        const current = readActiveHead((await transaction.get(headRef)).data());
        const existing = await transaction.get(archive);
        if (!active() || current?.generation !== head.generation) return false;
        if (!existing.exists()) {
          transaction.set(archive, {
            revision: plan.revision,
            manifest: plan.serialized,
            savedAt: Date.now(),
          });
        }
        return true;
      });
    },

    async listConflicts(): Promise<CloudConflict[]> {
      const result = await getDocsFromServer(conflicts);
      return result.docs
        .map((snapshot) => {
          const data = snapshot.data();
          const head = readHead(data);
          if (!head || typeof data.savedAt !== 'number') throw new Error('Invalid conflict backup');
          return { ...head, id: snapshot.id, savedAt: data.savedAt };
        })
        .sort((a, b) => b.savedAt - a.savedAt);
    },
  };
}

export function getWorkspaceFirestore(app: FirebaseApp) {
  const db = getFirestore(app);
  if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_USE_EMULATORS === 'true') {
    connectFirestoreEmulator(db, '127.0.0.1', 8180);
  }
  return db;
}
