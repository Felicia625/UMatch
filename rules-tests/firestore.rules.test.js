const fs = require('fs');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, deleteDoc, deleteField, arrayRemove, arrayUnion } = require('firebase/firestore');

let env;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'umatch-rules-test',
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/alice'), { uid: 'alice', username: 'alice', age: 21, photoVerified: false });
    await setDoc(doc(db, 'users/alice/private/account'), { name: 'Alice Full', email: 'alice@student.umn.ac.id', birthDate: '2005-01-01' });
    await setDoc(doc(db, 'users/bob'), { uid: 'bob', username: 'bob' });
    // An account made before the private document existed: the private data is still in the public document.
    await setDoc(doc(db, 'users/legacy'), { uid: 'legacy', username: 'legacy', name: 'Legacy Full', email: 'legacy@student.umn.ac.id', birthDate: '2004-02-03', age: 22 });
    await setDoc(doc(db, 'swipes/alice'), { liked: ['bob'], passed: [] });
    await setDoc(doc(db, 'swipes/bob'), { liked: ['alice'], passed: [] });
    await setDoc(doc(db, 'swipes/dave'), { liked: ['erin'], passed: [] });
    await setDoc(doc(db, 'swipes/erin'), { liked: ['dave'], passed: [] });
    await setDoc(doc(db, 'favorites/alice'), { favoriteUsers: ['bob'] });
    await setDoc(doc(db, 'matches/alice_bob'), { users: ['alice', 'bob'], lastMessage: 'hi' });
    await setDoc(doc(db, 'matches/alice_bob/chats/m1'), { senderId: 'alice', text: 'hi', pinned: false });
  });
});

const umn = (uid) => env.authenticatedContext(uid, { email: `${uid}@student.umn.ac.id`, email_verified: true }).firestore();
const fake = () => env.authenticatedContext('mallory', { email: 'mallory@example.com', email_verified: false }).firestore();
const guest = () => env.unauthenticatedContext().firestore();

describe('users', () => {
  test('guest cannot read', () => assertFails(getDoc(doc(guest(), 'users/alice'))));
  test('non-UMN / unverified account cannot read', () => assertFails(getDoc(doc(fake(), 'users/alice'))));
  test('verified UMN student can read', () => assertSucceeds(getDoc(doc(umn('bob'), 'users/alice'))));
  test('owner can update own bio', () => assertSucceeds(updateDoc(doc(umn('alice'), 'users/alice'), { bio: 'hello' })));
  test('owner cannot put a full name, email or birth date into the public profile', async () => {
    await assertFails(updateDoc(doc(umn('alice'), 'users/alice'), { name: 'Other' }));
    await assertFails(updateDoc(doc(umn('alice'), 'users/alice'), { email: 'alice@student.umn.ac.id' }));
    await assertFails(updateDoc(doc(umn('alice'), 'users/alice'), { birthDate: '2005-01-01' }));
  });
  test('a new public profile cannot contain the private fields', async () => {
    await assertFails(setDoc(doc(umn('carol'), 'users/carol'), { uid: 'carol', username: 'carol', email: 'carol@student.umn.ac.id' }));
    await assertSucceeds(setDoc(doc(umn('carol'), 'users/carol'), { uid: 'carol', username: 'carol', age: 20 }));
  });
  test('an old account can remove its private fields from the public profile (the one-time move)', () =>
    assertSucceeds(updateDoc(doc(umn('legacy'), 'users/legacy'), { name: deleteField(), email: deleteField(), birthDate: deleteField(), age: 22 })));
  test('an old account cannot edit its profile until the private fields are removed', () =>
    assertFails(updateDoc(doc(umn('legacy'), 'users/legacy'), { bio: 'x' })));
  test('owner cannot set photoVerified', () => assertFails(updateDoc(doc(umn('alice'), 'users/alice'), { photoVerified: true })));
  test("another user cannot update someone's profile", () => assertFails(updateDoc(doc(umn('bob'), 'users/alice'), { bio: 'x' })));
});

describe('users/{uid}/private/account (full name, email, birth date)', () => {
  const acc = (ctx, uid) => doc(ctx, `users/${uid}/private/account`);
  test('another verified UMN student cannot read it', () => assertFails(getDoc(acc(umn('bob'), 'alice'))));
  test('a guest and an unverified account cannot read it', async () => {
    await assertFails(getDoc(acc(guest(), 'alice')));
    await assertFails(getDoc(acc(fake(), 'alice')));
  });
  test('the owner can read it', () => assertSucceeds(getDoc(acc(umn('alice'), 'alice'))));
  test('the owner can change the birth date', () => assertSucceeds(updateDoc(acc(umn('alice'), 'alice'), { birthDate: '2004-12-31' })));
  test('the owner cannot change the full name or the email', async () => {
    await assertFails(updateDoc(acc(umn('alice'), 'alice'), { name: 'Other' }));
    await assertFails(updateDoc(acc(umn('alice'), 'alice'), { email: 'other@student.umn.ac.id' }));
  });
  test("nobody can write someone else's private document", async () => {
    await assertFails(updateDoc(acc(umn('bob'), 'alice'), { birthDate: '1999-01-01' }));
    await assertFails(setDoc(acc(umn('bob'), 'alice'), { name: 'x', email: 'x@student.umn.ac.id' }));
  });
  test('the owner can create it at sign-up (before the email is verified) but a non-UMN account cannot', async () => {
    const unverifiedUmn = env.authenticatedContext('dora', { email: 'dora@student.umn.ac.id', email_verified: false }).firestore();
    await assertSucceeds(setDoc(acc(unverifiedUmn, 'dora'), { name: 'Dora Full', email: 'dora@student.umn.ac.id', birthDate: '2005-05-05' }));
    await assertFails(setDoc(acc(fake(), 'mallory'), { name: 'M', email: 'mallory@example.com' }));
  });
  test('only the document named "account" exists in the private folder', () =>
    assertFails(setDoc(doc(umn('alice'), 'users/alice/private/other'), { x: 1 })));
  test('the owner can delete it (account deletion)', () => assertSucceeds(deleteDoc(acc(umn('alice'), 'alice'))));
});

describe('swipes, blocks, favorites', () => {
  test('non-UMN account cannot read swipes', () => assertFails(getDoc(doc(fake(), 'swipes/alice'))));
  test('verified user can read swipes (needed for mutual-like check)', () => assertSucceeds(getDoc(doc(umn('bob'), 'swipes/alice'))));
  test('owner can write own swipes', () => assertSucceeds(setDoc(doc(umn('carol'), 'swipes/carol'), { liked: ['alice'], passed: [] }, { merge: true })));
  test("cannot add yourself to someone else's liked list (forged like)", () =>
    assertFails(updateDoc(doc(umn('carol'), 'swipes/alice'), { liked: arrayUnion('carol') })));
  test("cannot write someone else's swipes at all, not even to remove your own id", () =>
    assertFails(updateDoc(doc(umn('alice'), 'swipes/bob'), { liked: arrayRemove('alice') })));
  test("cannot delete someone else's swipes document", () => assertFails(deleteDoc(doc(umn('carol'), 'swipes/alice'))));
  test('owner can write own blocks', () => assertSucceeds(setDoc(doc(umn('alice'), 'blocks/alice'), { blockedUsers: ['carol'] })));
  test("cannot remove yourself from someone else's block list", async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'blocks/alice'), { blockedUsers: ['carol'] }));
    await assertFails(setDoc(doc(umn('carol'), 'blocks/alice'), { blockedUsers: [] }));
  });
  test("cannot block people in someone else's name", () => assertFails(setDoc(doc(umn('carol'), 'blocks/alice'), { blockedUsers: ['bob'] })));
  test('non-UMN account cannot write blocks', () => assertFails(setDoc(doc(fake(), 'blocks/alice'), { blockedUsers: ['x'] })));
  test("another user cannot read someone's favorites", () => assertFails(getDoc(doc(umn('bob'), 'favorites/alice'))));
  test('owner can read own favorites', () => assertSucceeds(getDoc(doc(umn('alice'), 'favorites/alice'))));
});

describe('connections (graph)', () => {
  const conn = (ctx, uid) => doc(ctx, `connections/${uid}`);
  test('verified user can read someone else\'s published connections', () => assertSucceeds(getDoc(conn(umn('bob'), 'alice'))));
  test('non-UMN account cannot read connections', () => assertFails(getDoc(conn(fake(), 'alice'))));
  test('owner can publish a visible list', () => assertSucceeds(setDoc(conn(umn('alice'), 'alice'), { visible: true, partners: ['bob'] })));
  test('owner can hide: visible false with an empty list', () => assertSucceeds(setDoc(conn(umn('alice'), 'alice'), { visible: false, partners: [] })));
  test('hidden cannot still carry a list', () => assertFails(setDoc(conn(umn('alice'), 'alice'), { visible: false, partners: ['bob'] })));
  test("cannot write another person's connections", () => assertFails(setDoc(conn(umn('bob'), 'alice'), { visible: true, partners: ['bob'] })));
  test('owner can publish which connections are friend-first', () =>
    assertSucceeds(setDoc(conn(umn('alice'), 'alice'), { visible: true, partners: ['bob', 'carol'], friends: ['carol'] })));
  test('hidden cannot still carry a friends list', () =>
    assertFails(setDoc(conn(umn('alice'), 'alice'), { visible: false, partners: [], friends: ['carol'] })));
  test('friends must be a list', () =>
    assertFails(setDoc(conn(umn('alice'), 'alice'), { visible: true, partners: ['bob'], friends: 'bob' })));
  test('no extra fields', () => assertFails(setDoc(conn(umn('alice'), 'alice'), { visible: true, partners: [], note: 'x' })));
  test('owner can delete own document (account deletion)', async () => {
    await assertSucceeds(setDoc(conn(umn('alice'), 'alice'), { visible: true, partners: [] }));
    await assertSucceeds(deleteDoc(conn(umn('alice'), 'alice')));
  });
});

describe('matches', () => {
  test('non-member cannot read a match', () => assertFails(getDoc(doc(umn('carol'), 'matches/alice_bob'))));
  test('member can read a match', () => assertSucceeds(getDoc(doc(umn('bob'), 'matches/alice_bob'))));
  test('cannot create a match without a mutual like', () =>
    assertFails(setDoc(doc(umn('carol'), 'matches/alice_carol'), { users: ['alice', 'carol'], lastMessage: '' })));
  test('can create a match after a mutual like', () =>
    assertSucceeds(setDoc(doc(umn('erin'), 'matches/dave_erin'), { users: ['dave', 'erin'], lastMessage: '' })));
  test('member cannot change the users array', () =>
    assertFails(updateDoc(doc(umn('alice'), 'matches/alice_bob'), { users: ['alice', 'carol'] })));
  test('cannot force a match by forging the other person\'s like', async () => {
    await assertFails(updateDoc(doc(umn('carol'), 'swipes/alice'), { liked: arrayUnion('carol') }));
    await assertFails(setDoc(doc(umn('carol'), 'matches/alice_carol'), { users: ['alice', 'carol'], lastMessage: '' }));
  });
  test('a match must use the pair id (sorted ids)', () =>
    assertFails(setDoc(doc(umn('erin'), 'matches/erin_dave'), { users: ['dave', 'erin'], lastMessage: '' })));
  test('a match needs two different people', () =>
    assertFails(setDoc(doc(umn('dave'), 'matches/dave_dave'), { users: ['dave', 'dave'], lastMessage: '' })));
  test('cannot create a match when either person has blocked the other', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'blocks/dave'), { blockedUsers: ['erin'] }));
    await assertFails(setDoc(doc(umn('erin'), 'matches/dave_erin'), { users: ['dave', 'erin'], lastMessage: '' }));
  });
  test('member can update the preview and the mode', () =>
    assertSucceeds(updateDoc(doc(umn('alice'), 'matches/alice_bob'), { lastMessage: 'yo', lastSenderId: 'alice', friend: true })));
  test('member cannot add other fields to a match', () =>
    assertFails(updateDoc(doc(umn('alice'), 'matches/alice_bob'), { admin: true })));
});

describe('chats', () => {
  const chat = (ctx, id = 'm1') => doc(ctx, `matches/alice_bob/chats/${id}`);
  test('non-member cannot read', () => assertFails(getDoc(chat(umn('carol')))));
  test('non-member cannot send', () => assertFails(setDoc(chat(umn('carol'), 'm2'), { senderId: 'carol', text: 'x' })));
  test('member can send as self', () => assertSucceeds(setDoc(chat(umn('bob'), 'm2'), { senderId: 'bob', text: 'yo' })));
  test('member cannot send as the other person', () => assertFails(setDoc(chat(umn('bob'), 'm2'), { senderId: 'alice', text: 'fake' })));
  test('sender can edit own message', () => assertSucceeds(updateDoc(chat(umn('alice')), { text: 'edited', edited: true })));
  test("partner cannot edit the other person's message", () => assertFails(updateDoc(chat(umn('bob')), { text: 'tampered' })));
  test('partner can pin a message', () => assertSucceeds(updateDoc(chat(umn('bob')), { pinned: true })));
  test('member can delete (account deletion)', () => assertSucceeds(deleteDoc(chat(umn('bob')))));
  test('a message can be 2000 characters but not more', async () => {
    await assertSucceeds(setDoc(chat(umn('bob'), 'ok'), { senderId: 'bob', text: 'a'.repeat(2000) }));
    await assertFails(setDoc(chat(umn('bob'), 'long'), { senderId: 'bob', text: 'a'.repeat(2001) }));
  });
  test('text must be a string', () => assertFails(setDoc(chat(umn('bob'), 'm3'), { senderId: 'bob', text: 123 })));
  test('sender cannot change who sent a message', () => assertFails(updateDoc(chat(umn('alice')), { senderId: 'bob' })));
  test('sender cannot add other fields while editing', () => assertFails(updateDoc(chat(umn('alice')), { text: 'x', reaction: 'y' })));
  test('edited text is limited too', () => assertFails(updateDoc(chat(umn('alice')), { text: 'a'.repeat(2001), edited: true })));
  test('nobody can send when the other person has blocked them', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'blocks/bob'), { blockedUsers: ['alice'] }));
    await assertFails(setDoc(chat(umn('alice'), 'm4'), { senderId: 'alice', text: 'hi' }));
  });
  test('the person who blocked cannot send either, until they unblock', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'blocks/bob'), { blockedUsers: ['alice'] }));
    await assertFails(setDoc(chat(umn('bob'), 'm5'), { senderId: 'bob', text: 'hi' }));
  });
});
