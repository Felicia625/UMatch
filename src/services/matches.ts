import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  Unsubscribe,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { Match } from '../types';
import { toDate } from '../utils/dates';

export const partnerOf = (match: Match, myId: string) => match.users.find((u) => u !== myId);

/** Live list of my matches (same query as MatchListFragment). */
export function subscribeToMatches(
  myId: string,
  onData: (matches: Match[]) => void,
  onError: (e: unknown) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'matches'), where('users', 'array-contains', myId)),
    (snap) => {
      const matches: Match[] = [];
      snap.docs.forEach((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        if (!Array.isArray(data.users) || data.users.length !== 2) return;
        matches.push({
          id: d.id,
          users: [data.users[0], data.users[1]],
          lastMessage: data.lastMessage ?? '',
          friend: typeof data.friend === 'boolean' ? data.friend : undefined,
          timestamp: toDate(data.timestamp),
        });
      });
      onData(matches);
    },
    onError,
  );
}

export type MatchEvent =
  | { kind: 'match'; match: Match } // someone matched with me
  | { kind: 'message'; match: Match; text: string }; // a new message from my match

/**
 * New matches and new incoming messages, for notifications. The first snapshot (everything that already exists) is
 * ignored, and so are my own writes.
 */
export function subscribeToMatchEvents(
  myId: string,
  onEvent: (event: MatchEvent) => void,
  onError: (e: unknown) => void,
): Unsubscribe {
  let first = true;
  // The time of the last message seen per match. A match document also changes when its mode changes (a friend match
  // becoming a dating match); that must not look like a new message from the other person.
  const lastStamp = new Map<string, number>();
  const stampOf = (v: unknown) => toDate(v)?.getTime() ?? 0;
  return onSnapshot(
    query(collection(db, 'matches'), where('users', 'array-contains', myId)),
    (snap) => {
      if (first) {
        first = false;
        snap.docs.forEach((d) => lastStamp.set(d.id, stampOf(d.data({ serverTimestamps: 'estimate' }).timestamp)));
        return;
      }
      snap.docChanges().forEach((change) => {
        const data = change.doc.data({ serverTimestamps: 'estimate' });
        const stamp = stampOf(data.timestamp);
        const previous = lastStamp.get(change.doc.id);
        lastStamp.set(change.doc.id, stamp);
        if (change.doc.metadata.hasPendingWrites) return; // written by this phone
        if (!Array.isArray(data.users) || data.users.length !== 2) return;
        const match: Match = {
          id: change.doc.id,
          users: [data.users[0], data.users[1]],
          lastMessage: data.lastMessage ?? '',
          friend: typeof data.friend === 'boolean' ? data.friend : undefined,
          timestamp: toDate(data.timestamp),
        };
        if (change.type === 'added') onEvent({ kind: 'match', match });
        else if (change.type === 'modified' && data.lastSenderId && data.lastSenderId !== myId && stamp !== previous) {
          onEvent({ kind: 'message', match, text: match.lastMessage });
        }
      });
    },
    onError,
  );
}

export interface MatchMeta {
  iLiked: Set<string>;
  likedMe: Set<string>;
  iBlocked: Set<string>;
  blockedMe: Set<string>;
  favorites: Set<string>;
}

const list = (v: unknown): string[] => (Array.isArray(v) ? (v as string[]) : []);

/**
 * Everything needed to sort matches into Active / Inactive / Blocked and mark favourites. MatchListFragment read two
 * swipes documents per match; these five reads cover all matches at once.
 */
// Names the read that failed, so a Firestore "permission-denied" points at the rule that is missing.
const read = <T>(label: string, promise: Promise<T>): Promise<T> =>
  promise.catch((e) => {
    console.warn(`Firestore read failed: ${label}`, e);
    throw e;
  });

export async function loadMatchMeta(myId: string): Promise<MatchMeta> {
  const [mine, likedMe, myBlocks, blockedMe, favs] = await Promise.all([
    read('swipes/me', getDoc(doc(db, 'swipes', myId))),
    read('swipes where liked contains me', getDocs(query(collection(db, 'swipes'), where('liked', 'array-contains', myId)))),
    read('blocks/me', getDoc(doc(db, 'blocks', myId))),
    read('blocks where blockedUsers contains me', getDocs(query(collection(db, 'blocks'), where('blockedUsers', 'array-contains', myId)))),
    getDoc(doc(db, 'favorites', myId)).catch((e) => {
      console.warn('Cannot read favorites (check the favorites rule in Firestore)', e);
      return null;
    }),
  ]);
  return {
    iLiked: new Set(list(mine.data()?.liked)),
    likedMe: new Set(likedMe.docs.map((d) => d.id)),
    iBlocked: new Set(list(myBlocks.data()?.blockedUsers)),
    blockedMe: new Set(blockedMe.docs.map((d) => d.id)),
    favorites: new Set(list(favs?.data()?.favoriteUsers)),
  };
}

export const blockUser = (myId: string, otherId: string) =>
  setDoc(doc(db, 'blocks', myId), { blockedUsers: arrayUnion(otherId) }, { merge: true });

export const unblockUser = (myId: string, otherId: string) =>
  setDoc(doc(db, 'blocks', myId), { blockedUsers: arrayRemove(otherId) }, { merge: true });

export const addFavorite = (myId: string, otherId: string) =>
  setDoc(doc(db, 'favorites', myId), { favoriteUsers: arrayUnion(otherId) }, { merge: true });

export const removeFavorite = (myId: string, otherId: string) =>
  setDoc(doc(db, 'favorites', myId), { favoriteUsers: arrayRemove(otherId) }, { merge: true });

/** The checks ChatFragment ran before opening: still a mutual match, and nobody blocked anybody. */
export async function canChat(myId: string, partnerId: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  const [mine, theirs, myBlocks, theirBlocks] = await Promise.all([
    getDoc(doc(db, 'swipes', myId)),
    getDoc(doc(db, 'swipes', partnerId)),
    getDoc(doc(db, 'blocks', myId)),
    getDoc(doc(db, 'blocks', partnerId)),
  ]);
  if (!list(mine.data()?.liked).includes(partnerId) || !list(theirs.data()?.liked).includes(myId)) {
    return { ok: false, reason: 'This match is no longer valid.' };
  }
  if (list(myBlocks.data()?.blockedUsers).includes(partnerId)) return { ok: false, reason: 'You have blocked this user.' };
  if (list(theirBlocks.data()?.blockedUsers).includes(myId)) return { ok: false, reason: 'You cannot chat with this user.' };
  return { ok: true };
}
