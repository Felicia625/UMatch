import {
  collection,
  doc,
  DocumentReference,
  getDocs,
  query,
  where,
  writeBatch,
  WriteBatch,
} from 'firebase/firestore';
import { deleteUser, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { auth, db } from '../config/firebase';
import { AppError } from './auth';

type Op = (batch: WriteBatch) => void;

async function commit(ops: Op[]): Promise<void> {
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    ops.slice(i, i + 400).forEach((op) => op(batch));
    await batch.commit();
  }
}

/**
 * Same clean-up as ProfileFragment.deleteAccount(), with two changes:
 *  - it asks for the password first and re-authenticates, so the final account deletion cannot fail halfway
 *    ("requires recent login") after the data is already gone;
 *  - it only deletes the person's own data and their matches and chats.
 * When you build your own backend this belongs in one server-side function.
 */
export async function deleteAccount(password: string): Promise<void> {
  const user = auth.currentUser;
  if (!user?.email) throw new AppError('not-signed-in', 'You are not signed in.');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  const uid = user.uid;

  // Other people's swipes / blocks lists are not touched any more (the rules only let a person write their own); an id
  // that stays behind in them points at a profile that no longer exists and is skipped when profiles are loaded.
  const matches = await getDocs(query(collection(db, 'matches'), where('users', 'array-contains', uid)));

  const ops: Op[] = [];

  for (const match of matches.docs) {
    const chats = await getDocs(collection(match.ref, 'chats'));
    chats.docs.forEach((c) => ops.push((b) => b.delete(c.ref)));
    ops.push((b) => b.delete(match.ref));
  }

  // The private document is a sub-collection document: deleting users/{uid} does not delete it.
  const own: DocumentReference[] = [
    doc(db, 'swipes', uid),
    doc(db, 'blocks', uid),
    doc(db, 'connections', uid),
    doc(db, 'users', uid, 'private', 'account'),
    doc(db, 'users', uid),
  ];
  own.forEach((ref) => ops.push((b) => b.delete(ref)));

  await commit(ops);
  await deleteUser(user); // AuthGate sends the user back to onboarding once the auth state clears
}
