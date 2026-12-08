import {
  collection,
  doc,
  DocumentData,
  deleteField,
  documentId,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { MAJORS } from '../constants/options';
import { Gender, MajorCode, PrivateAccount, RegistrationInput, UserProfile } from '../types';
import { ageFromBirthDate } from '../utils/age';
import { oppositeGender } from '../utils/preferences';

// The existing Firestore data is a little inconsistent (age is a string, gender sometimes 'Male', majors sometimes
// display names). These helpers accept both old and new shapes so existing users keep working.
const toGender = (v: unknown): Gender | undefined => {
  if (v === 'M' || v === 'Male') return 'M';
  if (v === 'F' || v === 'Female') return 'F';
  return undefined;
};

const toMajor = (v: unknown): MajorCode | undefined => MAJORS.find((m) => m.code === v || m.label === v)?.code;

// Old data holds 'All', 'ANY', 'No Preferences', 'Senior', 'Junior', 'Seangkatan' or a literal year.
const toYearPref = (v: unknown): string => {
  if (typeof v !== 'string') return 'All';
  const s = v.trim();
  if (!s || /^(all|any|no preferences?)$/i.test(s)) return 'All';
  const canonical = ['Senior', 'Junior', 'Seangkatan'].find((c) => c.toLowerCase() === s.toLowerCase());
  return canonical ?? s;
};

export function toUserProfile(uid: string, d: DocumentData): UserProfile {
  const gender = toGender(d.gender) ?? 'M';
  const pref = d.preference ?? {};
  // Deliberately never reads `password` or `fcmToken` into the profile object.
  return {
    uid,
    username: d.username ?? '',
    // Never reads `name`, `email` or `birthDate`: those are private (see getAccount). The age is a stored number.
    age: Number(d.age) || 0,
    gender,
    major: toMajor(d.major),
    schoolyear: String(d.schoolyear ?? ''),
    school: d.school ?? 'UMN',
    bio: d.bio ?? '',
    photoUrl: d.photoUrl ?? '',
    photoUrls: Array.isArray(d.photoUrls) ? d.photoUrls : [],
    photoVerified: d.photoVerified === true,
    friendFirst: d.friendFirst === true,
    interests: Array.isArray(d.interests) ? d.interests : [],
    preference: {
      gender: oppositeGender(gender), // always the opposite gender, whatever an older document says
      yearPreferences: toYearPref(pref.yearPreferences),
      majorPreferences: (Array.isArray(pref.majorPreferences) ? pref.majorPreferences : [])
        .map(toMajor)
        .filter((m: MajorCode | undefined): m is MajorCode => !!m),
    },
  };
}

export async function getUser(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? toUserProfile(snap.id, snap.data()) : null;
}

// Firestore allows at most 10 ids per `in` query, so load in chunks.
export async function getUsersByIds(ids: string[]): Promise<UserProfile[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 10) chunks.push(ids.slice(i, i + 10));
  const snaps = await Promise.all(
    chunks.map((c) => getDocs(query(collection(db, 'users'), where(documentId(), 'in', c)))),
  );
  return snaps.flatMap((s) => s.docs.map((d) => toUserProfile(d.id, d.data())));
}

const accountRef = (uid: string) => doc(db, 'users', uid, 'private', 'account');

export async function createUserDocument(uid: string, input: RegistrationInput): Promise<void> {
  const batch = writeBatch(db);
  // Private data: only the owner can read it.
  batch.set(accountRef(uid), { name: input.name, email: input.email, birthDate: input.birthDate });
  batch.set(doc(db, 'users', uid), {
    uid,
    username: input.username,
    age: ageFromBirthDate(input.birthDate) ?? 0,
    gender: input.gender,
    major: input.major,
    schoolyear: input.schoolyear,
    school: 'UMN',
    bio: '',
    photoUrl: '',
    photoUrls: [],
    photoVerified: false,
    friendFirst: input.friendFirst,
    interests: [],
    // Default preference = opposite gender, same as the Android app
    preference: {
      gender: oppositeGender(input.gender),
      yearPreferences: 'All',
      majorPreferences: [],
    },
    createdAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function updateUser(uid: string, patch: Partial<Omit<UserProfile, 'uid'>>): Promise<void> {
  await updateDoc(doc(db, 'users', uid), patch as DocumentData);
}

/** The signed-in person's own private data (full name, email, birth date). Other people cannot read it. */
export async function getAccount(uid: string): Promise<PrivateAccount | null> {
  const snap = await getDoc(accountRef(uid));
  if (!snap.exists()) return null;
  const d = snap.data();
  return {
    name: typeof d.name === 'string' ? d.name : '',
    email: typeof d.email === 'string' ? d.email : '',
    birthDate: typeof d.birthDate === 'string' ? d.birthDate : undefined,
  };
}

/** Only the birth date can be changed; the name and the email are fixed by the rules. */
export async function updateAccount(uid: string, patch: { birthDate: string }): Promise<void> {
  await updateDoc(accountRef(uid), patch);
}

/**
 * Runs once after sign-in. Accounts made before the private document existed still have `name`, `email` and `birthDate`
 * in the public users/{uid} document, where every verified student can read them. This copies them to the private
 * document, removes them from the public one, and keeps the public `age` number up to date.
 */
export async function moveToPrivateAccount(uid: string, authEmail?: string | null): Promise<void> {
  const [pub, priv] = await Promise.all([getDoc(doc(db, 'users', uid)), getDoc(accountRef(uid))]);
  if (!pub.exists()) return;
  const d = pub.data();
  const legacy = (['email', 'name', 'birthDate'] as const).filter((k) => k in d);

  if (!priv.exists() && legacy.length > 0) {
    await setDoc(accountRef(uid), {
      name: typeof d.name === 'string' ? d.name : '',
      email: typeof d.email === 'string' ? d.email : authEmail ?? '',
      ...(typeof d.birthDate === 'string' ? { birthDate: d.birthDate } : {}),
    });
  }

  const birthDate = (priv.exists() ? priv.data().birthDate : undefined) ?? d.birthDate;
  const age = typeof birthDate === 'string' ? ageFromBirthDate(birthDate) : null;

  const patch: DocumentData = {};
  legacy.forEach((k) => (patch[k] = deleteField()));
  if (age !== null && age !== d.age) patch.age = age;
  if (Object.keys(patch).length > 0) await updateDoc(doc(db, 'users', uid), patch);
}
