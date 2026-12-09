import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AccountCode,
  BpoppState,
  BpoppTransaction,
  CashCountState,
  HonorMember,
  MonthlyAttendanceSheet,
  SchoolProfile,
} from '../types/bpopp';

export const SHARED_SCHOOL_WORKSPACE_ID = 'smamio_shared';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'smam10gkb@gmail.com';

export interface WorkspaceMemberRecord {
  uid: string;
  email: string;
  role: 'admin' | 'editor' | 'viewer';
  addedBy: string;
}

export interface CloudSyncHandles {
  workspaceId: string;
  userRole: 'owner' | 'admin' | 'editor' | 'viewer';
  members: WorkspaceMemberRecord[];
}

export function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
  return cleaned || `doc_${Date.now()}`;
}

export function getDefaultWorkspaceIdForUser(user: User): string {
  if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
    return SHARED_SCHOOL_WORKSPACE_ID;
  }
  return sanitizeDocId(`ws_${user.uid}`);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      result[k] = v;
    }
  }
  return result;
}

function sanitizeProfile(profile: SchoolProfile): SchoolProfile {
  return {
    ...profile,
    namaSekolah: (profile.namaSekolah || 'SMA MUHAMMADIYAH 10 GKB GRESIK').slice(0, 160),
    nipKepalaSekolah: profile.nipKepalaSekolah || '-',
    nipBendahara: profile.nipBendahara || '-',
  };
}

function sanitizeHolidays(holidays: string[]): string[] {
  return holidays
    .filter((h) => typeof h === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h))
    .slice(0, 100);
}

function sanitizeAccountCodePayload(code: AccountCode) {
  const base: Record<string, unknown> = {
    kode: code.kode.slice(0, 40),
    uraian: (code.uraian || '-').slice(0, 240),
    paguAnggaran: Math.max(0, Math.round(Number(code.paguAnggaran) || 0)),
  };
  if (code.komponenBpopp) {
    base.komponenBpopp = code.komponenBpopp.slice(0, 240);
  }
  if (code.standarNasional) {
    base.standarNasional = code.standarNasional.slice(0, 10);
  }
  if (
    typeof code.komponenKolom === 'number' &&
    code.komponenKolom >= 3 &&
    code.komponenKolom <= 14
  ) {
    base.komponenKolom = Math.round(code.komponenKolom);
  }
  if (code.jenisBelanja) {
    base.jenisBelanja = code.jenisBelanja;
  }
  return base;
}

function sanitizeTransactionPayload(tx: BpoppTransaction) {
  const cleanId = sanitizeDocId(tx.id);
  const validTanggal = /^\d{4}-\d{2}-\d{2}$/.test(tx.tanggal)
    ? tx.tanggal
    : '2026-01-01';
  const base: Record<string, unknown> = {
    id: cleanId,
    tanggal: validTanggal,
    nomorBku: (tx.nomorBku || '01/').slice(0, 64),
    kodeRekening: (tx.kodeRekening || '').slice(0, 64),
    uraian: (tx.uraian || 'Transaksi').slice(0, 300),
    penerima: (tx.penerima || '-').slice(0, 160),
    jenis: tx.jenis,
    metode: tx.metode,
    nominal: Math.max(0, Math.round(Number(tx.nominal) || 0)),
    pajak: stripUndefined({
      ppn: Math.max(0, Math.round(Number(tx.pajak?.ppn) || 0)),
      pph21: Math.max(0, Math.round(Number(tx.pajak?.pph21) || 0)),
      pph22: Math.max(0, Math.round(Number(tx.pajak?.pph22) || 0)),
      pph23: Math.max(0, Math.round(Number(tx.pajak?.pph23) || 0)),
      sudahDisetor: Boolean(tx.pajak?.sudahDisetor ?? true),
      tanggalSetor: tx.pajak?.tanggalSetor,
      ntpn: tx.pajak?.ntpn,
    }),
  };
  if (tx.terimaDari) {
    base.terimaDari = tx.terimaDari.slice(0, 160);
  }
  if (tx.standarNasional) {
    base.standarNasional = tx.standarNasional.slice(0, 10);
  }
  if (
    typeof tx.komponenKolom === 'number' &&
    tx.komponenKolom >= 3 &&
    tx.komponenKolom <= 14
  ) {
    base.komponenKolom = Math.round(tx.komponenKolom);
  }
  if (tx.jenisBelanja) {
    base.jenisBelanja = tx.jenisBelanja;
  }
  if (tx.inventaris) {
    base.inventaris = stripUndefined({
      isInventaris: Boolean(tx.inventaris.isInventaris),
      namaBarang: tx.inventaris.namaBarang,
      jumlahUnit: tx.inventaris.jumlahUnit,
      hargaSatuan: tx.inventaris.hargaSatuan,
    });
  }
  if (tx.catatan) {
    base.catatan = tx.catatan.slice(0, 400);
  }
  return base;
}

function sanitizeHonorMemberPayload(member: HonorMember) {
  const cleanId = sanitizeDocId(member.id);
  const base: Record<string, unknown> = {
    id: cleanId,
    nama: (member.nama || 'Tanpa Nama').slice(0, 160),
    status: (member.status || 'PTT').slice(0, 120),
    skema: member.skema,
    nominal: Math.max(0, Math.round(Number(member.nominal) || 0)),
    defaultPertemuan: Math.max(0, Math.min(31, Math.round(Number(member.defaultPertemuan) || 0))),
  };
  if (Array.isArray(member.routineDays)) {
    base.routineDays = member.routineDays
      .map((d) => Math.round(Number(d)))
      .filter((d) => d >= 0 && d <= 6)
      .slice(0, 7);
  }
  return base;
}

// Track existing createdAt timestamps so updates always satisfy createdAt == existing().createdAt
const createdAtCache = new Map<string, Timestamp>();

function cacheCreatedAt(path: string, data: Record<string, unknown> | undefined) {
  if (data && data.createdAt instanceof Timestamp) {
    createdAtCache.set(path, data.createdAt);
  }
}

async function getPreservedCreatedAt(path: string): Promise<unknown> {
  const cached = createdAtCache.get(path);
  if (cached) return cached;
  try {
    const ref = doc(db, path);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const ts = snap.data()?.createdAt;
      if (ts instanceof Timestamp) {
        createdAtCache.set(path, ts);
        return ts;
      }
    }
  } catch {
    // Fallback to serverTimestamp for create path
  }
  return serverTimestamp();
}

export async function ensureUserDocument(
  user: User,
  preferredWorkspaceId?: string
): Promise<string> {
  const userPath = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    const fallbackWs = preferredWorkspaceId || getDefaultWorkspaceIdForUser(user);

    if (!snap.exists()) {
      const wsId = sanitizeDocId(fallbackWs);
      await setDoc(userRef, {
        uid: user.uid,
        email: (user.email || 'user@example.com').slice(0, 160),
        displayName: (user.displayName || user.email || 'Bendahara').slice(0, 120),
        activeWorkspaceId: wsId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return wsId;
    }

    const existing = snap.data();
    cacheCreatedAt(userPath, existing);
    const activeWs = sanitizeDocId(
      preferredWorkspaceId || String(existing.activeWorkspaceId || fallbackWs)
    );

    if (preferredWorkspaceId && existing.activeWorkspaceId !== activeWs) {
      await setDoc(
        userRef,
        {
          uid: existing.uid,
          email: existing.email,
          displayName: (user.displayName || existing.displayName || '').slice(0, 120),
          activeWorkspaceId: activeWs,
          createdAt: existing.createdAt,
          updatedAt: serverTimestamp(),
        },
        { merge: false }
      );
    }

    return activeWs;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

async function commitBatchedOps(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>,
  pathContext: string
): Promise<void> {
  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const chunk = ops.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of chunk) {
        op(batch);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, pathContext);
  }
}

export async function bootstrapWorkspaceIfMissing(
  user: User,
  workspaceId: string,
  seedState: BpoppState
): Promise<boolean> {
  const wsPath = `workspaces/${workspaceId}`;
  try {
    const wsRef = doc(db, 'workspaces', workspaceId);
    const snap = await getDoc(wsRef);
    if (snap.exists()) {
      cacheCreatedAt(wsPath, snap.data());
      return false;
    }

    // Create root workspace doc first so subcollection security rules checking workspaceExists() pass
    await setDoc(wsRef, {
      ownerId: user.uid,
      profile: sanitizeProfile(seedState.profile),
      cashCount: seedState.cashCount,
      holidays: sanitizeHolidays(seedState.holidays),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    // Seed owner as admin member
    ops.push((batch) => {
      batch.set(doc(db, 'workspaces', workspaceId, 'members', user.uid), {
        uid: user.uid,
        email: (user.email || 'admin@smamio.sch.id').slice(0, 160),
        role: 'admin',
        addedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // Seed account codes
    for (const acc of seedState.accountCodes) {
      const codeId = sanitizeDocId(acc.kode);
      ops.push((batch) => {
        batch.set(doc(db, 'workspaces', workspaceId, 'accountCodes', codeId), {
          ...sanitizeAccountCodePayload(acc),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }

    // Seed transactions
    for (const tx of seedState.transactions) {
      const txId = sanitizeDocId(tx.id);
      ops.push((batch) => {
        batch.set(doc(db, 'workspaces', workspaceId, 'transactions', txId), {
          ...sanitizeTransactionPayload({ ...tx, id: txId }),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }

    // Seed honor members
    for (const m of seedState.honorMembers) {
      const mId = sanitizeDocId(m.id);
      ops.push((batch) => {
        batch.set(doc(db, 'workspaces', workspaceId, 'honorMembers', mId), {
          ...sanitizeHonorMemberPayload({ ...m, id: mId }),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }

    // Seed monthly attendance
    for (const [monthKey, sheet] of Object.entries(seedState.monthlyAttendance)) {
      if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;
      ops.push((batch) => {
        batch.set(doc(db, 'workspaces', workspaceId, 'monthlyAttendance', monthKey), {
          monthKey,
          records: sheet.records,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }

    await commitBatchedOps(ops, wsPath);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, wsPath);
  }
}

export function subscribeWorkspace(
  workspaceId: string,
  fallbackState: BpoppState,
  onSync: (nextState: BpoppState, members: WorkspaceMemberRecord[]) => void,
  onSyncError?: (error: Error) => void
): Unsubscribe {
  let currentProfile: SchoolProfile = fallbackState.profile;
  let currentCashCount: CashCountState = fallbackState.cashCount;
  let currentHolidays: string[] = fallbackState.holidays;
  let currentAccountCodes: AccountCode[] = fallbackState.accountCodes;
  let currentTransactions: BpoppTransaction[] = fallbackState.transactions;
  let currentHonorMembers: HonorMember[] = fallbackState.honorMembers;
  let currentMonthlyAttendance: Record<string, MonthlyAttendanceSheet> =
    fallbackState.monthlyAttendance;
  let currentMembers: WorkspaceMemberRecord[] = [];

  let readyFlags = {
    ws: false,
    codes: false,
    tx: false,
    members: false,
    honor: false,
    att: false,
  };

  const emit = () => {
    if (
      !readyFlags.ws ||
      !readyFlags.codes ||
      !readyFlags.tx ||
      !readyFlags.honor ||
      !readyFlags.att
    ) {
      return;
    }
    onSync(
      {
        profile: currentProfile,
        cashCount: currentCashCount,
        holidays: currentHolidays,
        accountCodes: currentAccountCodes,
        transactions: currentTransactions,
        honorMembers: currentHonorMembers,
        monthlyAttendance: currentMonthlyAttendance,
      },
      currentMembers
    );
  };

  const reportError = (err: unknown, op: OperationType, path: string) => {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      if (onSyncError && wrapped instanceof Error) {
        onSyncError(wrapped);
      }
    }
  };

  const unsubs: Unsubscribe[] = [];

  const wsPath = `workspaces/${workspaceId}`;
  unsubs.push(
    onSnapshot(
      doc(db, 'workspaces', workspaceId),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          cacheCreatedAt(wsPath, d);
          if (d.profile) currentProfile = { ...fallbackState.profile, ...d.profile };
          if (d.cashCount) currentCashCount = { ...fallbackState.cashCount, ...d.cashCount };
          if (Array.isArray(d.holidays)) currentHolidays = d.holidays;
        }
        readyFlags.ws = true;
        emit();
      },
      (err) => reportError(err, OperationType.GET, wsPath)
    )
  );

  const codesPath = `${wsPath}/accountCodes`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'workspaces', workspaceId, 'accountCodes'), limit(200)),
      (snap) => {
        const list: AccountCode[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          cacheCreatedAt(`${codesPath}/${docSnap.id}`, d);
          list.push({
            kode: d.kode,
            uraian: d.uraian,
            komponenBpopp: d.komponenBpopp,
            standarNasional: d.standarNasional,
            komponenKolom: d.komponenKolom,
            jenisBelanja: d.jenisBelanja,
            paguAnggaran: Number(d.paguAnggaran || 0),
          });
        });
        if (list.length > 0) {
          currentAccountCodes = list.sort((a, b) => a.kode.localeCompare(b.kode));
        }
        readyFlags.codes = true;
        emit();
      },
      (err) => reportError(err, OperationType.LIST, codesPath)
    )
  );

  const txPath = `${wsPath}/transactions`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'workspaces', workspaceId, 'transactions'), limit(500)),
      (snap) => {
        const list: BpoppTransaction[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          cacheCreatedAt(`${txPath}/${docSnap.id}`, d);
          list.push({
            id: d.id,
            tanggal: d.tanggal,
            nomorBku: d.nomorBku,
            kodeRekening: d.kodeRekening || '',
            uraian: d.uraian,
            penerima: d.penerima || '-',
            terimaDari: d.terimaDari,
            jenis: d.jenis,
            metode: d.metode,
            nominal: Number(d.nominal || 0),
            pajak: {
              ppn: Number(d.pajak?.ppn || 0),
              pph21: Number(d.pajak?.pph21 || 0),
              pph22: Number(d.pajak?.pph22 || 0),
              pph23: Number(d.pajak?.pph23 || 0),
              sudahDisetor: Boolean(d.pajak?.sudahDisetor ?? true),
              tanggalSetor: d.pajak?.tanggalSetor,
              ntpn: d.pajak?.ntpn,
            },
            standarNasional: d.standarNasional,
            komponenKolom: d.komponenKolom,
            jenisBelanja: d.jenisBelanja,
            inventaris: d.inventaris,
            catatan: d.catatan,
          });
        });
        currentTransactions = list;
        readyFlags.tx = true;
        emit();
      },
      (err) => reportError(err, OperationType.LIST, txPath)
    )
  );

  const honorPath = `${wsPath}/honorMembers`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'workspaces', workspaceId, 'honorMembers'), limit(200)),
      (snap) => {
        const list: HonorMember[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          cacheCreatedAt(`${honorPath}/${docSnap.id}`, d);
          list.push({
            id: d.id,
            nama: d.nama,
            status: d.status,
            skema: d.skema,
            nominal: Number(d.nominal || 0),
            defaultPertemuan: Number(d.defaultPertemuan || 0),
            routineDays: Array.isArray(d.routineDays) ? d.routineDays : undefined,
          });
        });
        currentHonorMembers = list;
        readyFlags.honor = true;
        emit();
      },
      (err) => reportError(err, OperationType.LIST, honorPath)
    )
  );

  const attPath = `${wsPath}/monthlyAttendance`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'workspaces', workspaceId, 'monthlyAttendance'), limit(60)),
      (snap) => {
        const map: Record<string, MonthlyAttendanceSheet> = {};
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          cacheCreatedAt(`${attPath}/${docSnap.id}`, d);
          if (d.monthKey && d.records) {
            map[d.monthKey] = {
              monthKey: d.monthKey,
              records: d.records,
            };
          }
        });
        currentMonthlyAttendance = map;
        readyFlags.att = true;
        emit();
      },
      (err) => reportError(err, OperationType.LIST, attPath)
    )
  );

  const membersPath = `${wsPath}/members`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'workspaces', workspaceId, 'members'), limit(100)),
      (snap) => {
        const list: WorkspaceMemberRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          cacheCreatedAt(`${membersPath}/${docSnap.id}`, d);
          list.push({
            uid: d.uid,
            email: d.email,
            role: d.role,
            addedBy: d.addedBy,
          });
        });
        currentMembers = list;
        readyFlags.members = true;
        emit();
      },
      (err) => reportError(err, OperationType.LIST, membersPath)
    )
  );

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}

export async function saveWorkspaceMetaToCloud(
  workspaceId: string,
  ownerIdFallback: string,
  profile: SchoolProfile,
  cashCount: CashCountState,
  holidays: string[]
): Promise<void> {
  const path = `workspaces/${workspaceId}`;
  try {
    const ref = doc(db, 'workspaces', workspaceId);
    const snap = await getDoc(ref);
    const createdAt = snap.exists() ? snap.data().createdAt : serverTimestamp();
    const ownerId = snap.exists() ? snap.data().ownerId : ownerIdFallback;
    await setDoc(ref, {
      ownerId,
      profile: sanitizeProfile(profile),
      cashCount,
      holidays: sanitizeHolidays(holidays),
      createdAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertTransactionToCloud(
  workspaceId: string,
  tx: BpoppTransaction
): Promise<void> {
  const txId = sanitizeDocId(tx.id);
  const path = `workspaces/${workspaceId}/transactions/${txId}`;
  try {
    const createdAt = await getPreservedCreatedAt(path);
    await setDoc(doc(db, 'workspaces', workspaceId, 'transactions', txId), {
      ...sanitizeTransactionPayload({ ...tx, id: txId }),
      createdAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTransactionFromCloud(
  workspaceId: string,
  txIdRaw: string
): Promise<void> {
  const txId = sanitizeDocId(txIdRaw);
  const path = `workspaces/${workspaceId}/transactions/${txId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'transactions', txId));
    createdAtCache.delete(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncTransactionSetToCloud(
  workspaceId: string,
  incoming: BpoppTransaction[],
  replaceAll: boolean
): Promise<void> {
  const colPath = `workspaces/${workspaceId}/transactions`;
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    if (replaceAll) {
      const existingSnap = await getDocs(
        query(collection(db, 'workspaces', workspaceId, 'transactions'), limit(500))
      );
      existingSnap.forEach((d) => {
        ops.push((batch) => batch.delete(d.ref));
        createdAtCache.delete(`${colPath}/${d.id}`);
      });
    }

    for (const tx of incoming) {
      const txId = sanitizeDocId(tx.id);
      const path = `${colPath}/${txId}`;
      const createdAt = replaceAll
        ? serverTimestamp()
        : await getPreservedCreatedAt(path);
      ops.push((batch) => {
        batch.set(doc(db, 'workspaces', workspaceId, 'transactions', txId), {
          ...sanitizeTransactionPayload({ ...tx, id: txId }),
          createdAt,
          updatedAt: serverTimestamp(),
        });
      });
    }

    await commitBatchedOps(ops, colPath);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncAccountCodesToCloud(
  workspaceId: string,
  codes: AccountCode[]
): Promise<void> {
  const colPath = `workspaces/${workspaceId}/accountCodes`;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'workspaces', workspaceId, 'accountCodes'), limit(200))
    );
    const keepIds = new Set(codes.map((c) => sanitizeDocId(c.kode)));
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    existingSnap.forEach((docSnap) => {
      cacheCreatedAt(`${colPath}/${docSnap.id}`, docSnap.data());
      if (!keepIds.has(docSnap.id)) {
        ops.push((batch) => batch.delete(docSnap.ref));
      }
    });

    for (const acc of codes) {
      const codeId = sanitizeDocId(acc.kode);
      const createdAt = createdAtCache.get(`${colPath}/${codeId}`) || serverTimestamp();
      ops.push((batch) => {
        batch.set(doc(db, 'workspaces', workspaceId, 'accountCodes', codeId), {
          ...sanitizeAccountCodePayload(acc),
          createdAt,
          updatedAt: serverTimestamp(),
        });
      });
    }

    await commitBatchedOps(ops, colPath);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function syncHonorMembersToCloud(
  workspaceId: string,
  members: HonorMember[]
): Promise<void> {
  const colPath = `workspaces/${workspaceId}/honorMembers`;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'workspaces', workspaceId, 'honorMembers'), limit(200))
    );
    const keepIds = new Set(members.map((m) => sanitizeDocId(m.id)));
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    existingSnap.forEach((docSnap) => {
      cacheCreatedAt(`${colPath}/${docSnap.id}`, docSnap.data());
      if (!keepIds.has(docSnap.id)) {
        ops.push((batch) => batch.delete(docSnap.ref));
      }
    });

    for (const m of members) {
      const mId = sanitizeDocId(m.id);
      const createdAt = createdAtCache.get(`${colPath}/${mId}`) || serverTimestamp();
      ops.push((batch) => {
        batch.set(doc(db, 'workspaces', workspaceId, 'honorMembers', mId), {
          ...sanitizeHonorMemberPayload({ ...m, id: mId }),
          createdAt,
          updatedAt: serverTimestamp(),
        });
      });
    }

    await commitBatchedOps(ops, colPath);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function saveMonthlyAttendanceToCloud(
  workspaceId: string,
  monthKey: string,
  sheet: MonthlyAttendanceSheet
): Promise<void> {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return;
  const path = `workspaces/${workspaceId}/monthlyAttendance/${monthKey}`;
  try {
    const createdAt = await getPreservedCreatedAt(path);
    await setDoc(doc(db, 'workspaces', workspaceId, 'monthlyAttendance', monthKey), {
      monthKey,
      records: sheet.records,
      createdAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function replaceFullWorkspaceInCloud(
  user: User,
  workspaceId: string,
  nextState: BpoppState
): Promise<void> {
  const wsPath = `workspaces/${workspaceId}`;
  try {
    await saveWorkspaceMetaToCloud(
      workspaceId,
      user.uid,
      nextState.profile,
      nextState.cashCount,
      nextState.holidays
    );
    await syncAccountCodesToCloud(workspaceId, nextState.accountCodes);
    await syncTransactionSetToCloud(workspaceId, nextState.transactions, true);
    await syncHonorMembersToCloud(workspaceId, nextState.honorMembers);

    const attPath = `${wsPath}/monthlyAttendance`;
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const [monthKey, sheet] of Object.entries(nextState.monthlyAttendance)) {
      if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;
      const createdAt = await getPreservedCreatedAt(`${attPath}/${monthKey}`);
      ops.push((batch) => {
        batch.set(doc(db, 'workspaces', workspaceId, 'monthlyAttendance', monthKey), {
          monthKey,
          records: sheet.records,
          createdAt,
          updatedAt: serverTimestamp(),
        });
      });
    }
    if (ops.length > 0) {
      await commitBatchedOps(ops, attPath);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, wsPath);
  }
}

export async function addWorkspaceMemberToCloud(
  workspaceId: string,
  addedByUid: string,
  memberUidRaw: string,
  email: string,
  role: 'admin' | 'editor' | 'viewer'
): Promise<void> {
  const memberUid = sanitizeDocId(memberUidRaw.trim());
  const path = `workspaces/${workspaceId}/members/${memberUid}`;
  try {
    const ref = doc(db, 'workspaces', workspaceId, 'members', memberUid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: memberUid,
        email: email.trim().slice(0, 160),
        role,
        addedBy: addedByUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      await setDoc(ref, {
        uid: existing.uid,
        email: existing.email,
        role,
        addedBy: existing.addedBy,
        createdAt: existing.createdAt,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeWorkspaceMemberFromCloud(
  workspaceId: string,
  memberUidRaw: string
): Promise<void> {
  const memberUid = sanitizeDocId(memberUidRaw.trim());
  const path = `workspaces/${workspaceId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
