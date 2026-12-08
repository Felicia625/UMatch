import { toUserProfile } from '../../src/services/users';

// users.ts imports Firebase; the pure conversion function does not need it, so Firebase is replaced with empty stubs.
jest.mock('../../src/config/firebase', () => ({ db: {}, auth: {} }));
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  deleteField: jest.fn(),
  doc: jest.fn(),
  documentId: jest.fn(),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  query: jest.fn(),
  serverTimestamp: jest.fn(),
  setDoc: jest.fn(),
  updateDoc: jest.fn(),
  where: jest.fn(),
  writeBatch: jest.fn(),
}));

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
