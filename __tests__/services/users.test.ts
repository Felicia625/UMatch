import * as firestore from 'firebase/firestore';
import {
  createUserDocument,
  getAccount,
  getUser,
  getUsersByIds,
  toUserProfile,
  updateAccount,
  updateUser,
} from '../../src/services/users';
import { RegistrationInput } from '../../src/types';
import { ageFromBirthDate } from '../../src/utils/age';

// users.ts imports Firebase; the tests do not need the real thing, so Firebase is replaced with stubs that remember
// how they were called. `doc` returns a small object that holds the path, so a test can see which document was used.
jest.mock('../../src/config/firebase', () => ({ db: {}, auth: {} }));
jest.mock('firebase/firestore', () => ({
  collection: jest.fn((_db: unknown, name: string) => ({ collection: name })),
  doc: jest.fn((_db: unknown, ...parts: string[]) => ({ path: parts.join('/') })),
  documentId: jest.fn(() => '__id__'),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  query: jest.fn((...args: unknown[]) => ({ query: args })),
  serverTimestamp: jest.fn(() => 'SERVER_TIME'),
  updateDoc: jest.fn(),
  where: jest.fn((...args: unknown[]) => ({ where: args })),
  writeBatch: jest.fn(),
}));

const fs = firestore as unknown as Record<string, jest.Mock>;

afterEach(() => {
  jest.useRealTimers();
});

describe('toUserProfile', () => {
  it('normalises an old-style document', () => {
    const profile = toUserProfile('abc', {
      username: 'a',
      password: 'plain-text-secret',
      age: '21',
      gender: 'Female',
      major: 'Informatika',
      schoolyear: 2023,
      preference: { gender: 'Male', yearPreferences: 'No Preferences', majorPreferences: ['Informatika', 'Teknik Elektro', '???'] },
    });
    expect(profile.uid).toBe('abc');
    expect(profile.gender).toBe('F');
    expect(profile.age).toBe(21);
    expect(profile.major).toBe('TI');
    expect(profile.schoolyear).toBe('2023');
    expect(profile.preference.gender).toBe('M'); // always the opposite gender
    expect(profile.preference.yearPreferences).toBe('All');
    expect(profile.preference.majorPreferences).toEqual(['TI', 'TE']); // unknown values are dropped
  });

  it('never copies the stored password', () => {
    const profile = toUserProfile('abc', { password: 'plain-text-secret' });
    expect(profile).not.toHaveProperty('password');
  });

  it('uses the stored age number', () => {
    expect(toUserProfile('abc', { age: 26 }).age).toBe(26);
  });

  it('never copies the private fields (name, email, birth date) into the public profile', () => {
    const profile = toUserProfile('abc', { name: 'A B', email: 'a@student.umn.ac.id', birthDate: '2000-05-20', age: 26 });
    expect(profile).not.toHaveProperty('name');
    expect(profile).not.toHaveProperty('email');
    expect(profile).not.toHaveProperty('birthDate');
  });

  it('reads friendFirst, which is false when missing', () => {
    expect(toUserProfile('a', { friendFirst: true }).friendFirst).toBe(true);
    expect(toUserProfile('a', {}).friendFirst).toBe(false);
  });

  it('fills sensible defaults for an empty document', () => {
    const profile = toUserProfile('a', {});
    expect(profile.gender).toBe('M');
    expect(profile.preference.gender).toBe('F');
    expect(profile.preference.yearPreferences).toBe('All');
    expect(profile.bio).toBe('');
    expect(profile.photoUrls).toEqual([]);
    expect(profile.age).toBe(0);
  });

  it('understands the other year-preference spellings', () => {
    expect(toUserProfile('a', { preference: { yearPreferences: 'ANY' } }).preference.yearPreferences).toBe('All');
    expect(toUserProfile('a', { preference: { yearPreferences: 'senior' } }).preference.yearPreferences).toBe('Senior');
    expect(toUserProfile('a', { preference: { yearPreferences: '2024' } }).preference.yearPreferences).toBe('2024');
  });
});

const snap = (data: Record<string, unknown> | null, id = 'abc') => ({
  id,
  exists: () => data !== null,
  data: () => data,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('getUser', () => {
  it('returns the profile of an existing user', async () => {
    fs.getDoc.mockResolvedValue(snap({ username: 'felicia', age: 21 }, 'u1'));
    const profile = await getUser('u1');
    expect(fs.doc).toHaveBeenCalledWith({}, 'users', 'u1');
    expect(profile).toMatchObject({ uid: 'u1', username: 'felicia', age: 21 });
  });

  it('returns null when the user does not exist', async () => {
    fs.getDoc.mockResolvedValue(snap(null));
    expect(await getUser('missing')).toBeNull();
  });
});

describe('getUsersByIds', () => {
  it('loads the users in chunks of 10 ids and joins the results', async () => {
    const ids = Array.from({ length: 12 }, (_, i) => `u${i}`);
    fs.getDocs
      .mockResolvedValueOnce({ docs: ids.slice(0, 10).map((id) => ({ id, data: () => ({ username: id }) })) })
      .mockResolvedValueOnce({ docs: ids.slice(10).map((id) => ({ id, data: () => ({ username: id }) })) });
    const users = await getUsersByIds(ids);
    expect(fs.getDocs).toHaveBeenCalledTimes(2);
    expect(users).toHaveLength(12);
    expect(users.map((u) => u.uid)).toEqual(ids);
  });

  it('does not query anything for an empty list', async () => {
    expect(await getUsersByIds([])).toEqual([]);
    expect(fs.getDocs).not.toHaveBeenCalled();
  });
});

describe('getAccount', () => {
  it('reads the private document users/{uid}/private/account', async () => {
    fs.getDoc.mockResolvedValue(snap({ name: 'A B', email: 'a@student.umn.ac.id', birthDate: '2000-05-20' }));
    const account = await getAccount('u1');
    expect(fs.doc).toHaveBeenCalledWith({}, 'users', 'u1', 'private', 'account');
    expect(account).toEqual({ name: 'A B', email: 'a@student.umn.ac.id', birthDate: '2000-05-20' });
  });

  it('returns null when there is no private document', async () => {
    fs.getDoc.mockResolvedValue(snap(null));
    expect(await getAccount('u1')).toBeNull();
  });

  it('ignores values that are not text', async () => {
    fs.getDoc.mockResolvedValue(snap({ name: 5, email: null, birthDate: 20000520 }));
    expect(await getAccount('u1')).toEqual({ name: '', email: '', birthDate: undefined });
  });
});

describe('updateAccount', () => {
  it('writes the new birth date to the private document only', async () => {
    await updateAccount('u1', { birthDate: '2001-01-02' });
    expect(fs.updateDoc).toHaveBeenCalledWith({ path: 'users/u1/private/account' }, { birthDate: '2001-01-02' });
  });
});

describe('updateUser', () => {
  it('writes the patch to the public document', async () => {
    await updateUser('u1', { bio: 'Hello' });
    expect(fs.updateDoc).toHaveBeenCalledWith({ path: 'users/u1' }, { bio: 'Hello' });
  });
});

describe('createUserDocument', () => {
  const input: RegistrationInput = {
    username: 'felicia',
    name: 'Felicia Sabatini',
    email: 'felicia@student.umn.ac.id',
    password: 'secret1',
    birthDate: '2000-05-20',
    gender: 'F',
    schoolyear: '2023',
    major: 'TI',
    friendFirst: true,
  };

  it('writes the private data and the public profile in one batch', async () => {
    const batch = { set: jest.fn(), commit: jest.fn().mockResolvedValue(undefined) };
    fs.writeBatch.mockReturnValue(batch);

    await createUserDocument('u1', input);

    expect(batch.set).toHaveBeenCalledTimes(2);
    const [privateCall, publicCall] = batch.set.mock.calls;
    expect(privateCall[0]).toEqual({ path: 'users/u1/private/account' });
    expect(privateCall[1]).toEqual({ name: 'Felicia Sabatini', email: 'felicia@student.umn.ac.id', birthDate: '2000-05-20' });
    expect(publicCall[0]).toEqual({ path: 'users/u1' });
    expect(batch.commit).toHaveBeenCalledTimes(1);
  });

  it('keeps name, email, birth date and password out of the public document', async () => {
    const batch = { set: jest.fn(), commit: jest.fn().mockResolvedValue(undefined) };
    fs.writeBatch.mockReturnValue(batch);

    await createUserDocument('u1', input);

    const publicDoc = batch.set.mock.calls[1][1];
    ['name', 'email', 'birthDate', 'password'].forEach((k) => expect(publicDoc).not.toHaveProperty(k));
    expect(typeof publicDoc.age).toBe('number'); // a number, worked out from the birth date
    expect(publicDoc.age).toBe(ageFromBirthDate('2000-05-20'));
    expect(publicDoc.friendFirst).toBe(true);
    expect(publicDoc.preference.gender).toBe('M'); // opposite gender by default
    expect(publicDoc.createdAt).toBe('SERVER_TIME');
  });
});
