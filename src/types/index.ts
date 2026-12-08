import { GENDERS, MAJORS } from '../constants/options';

export type Gender = (typeof GENDERS)[number]['code']; // 'M' | 'F'
export type MajorCode = (typeof MAJORS)[number]['code'];

export interface Preferences {
  gender: Gender;
  yearPreferences: string; // a school year like '2023', or 'All'
  majorPreferences: MajorCode[];
}

// users/{uid}  (readable by every verified UMN student, so it holds public data only)
// Note: the old Android app also stored the plain-text password here. It is intentionally NOT part of this type.
export interface UserProfile {
  uid: string;
  username: string;
  age: number; // stored as a number; refreshed from the private birth date by moveToPrivateAccount()
  gender: Gender;
  major?: MajorCode;
  schoolyear: string;
  school: string;
  bio: string;
  photoUrl: string;
  photoUrls: string[];
  photoVerified: boolean;
  friendFirst: boolean; // friend mode: only other friend-mode users are shown, any gender
  interests: string[];
  preference: Preferences;
}

// users/{uid}/private/account  (readable by the owner only)
export interface PrivateAccount {
  name: string; // full name, derived from the email at registration
  email: string;
  birthDate?: string; // 'YYYY-MM-DD'
}

export interface RegistrationInput {
  username: string;
  name: string;
  email: string;
  password: string;
  birthDate: string; // 'YYYY-MM-DD'
  gender: Gender;
  schoolyear: string;
  major: MajorCode;
  friendFirst: boolean;
}

// swipes/{uid}
export interface Swipes {
  liked: string[];
  passed: string[];
}

// matches/{uidA_uidB}  (ids sorted alphabetically, same as the Android app)
export interface Match {
  id: string;
  users: [string, string];
  lastMessage: string;
  timestamp: Date | null;
  /** Mode the match was formed in: true = Friend first, false = dating. Undefined on matches made before it was stored. */
  friend?: boolean;
}

// matches/{matchId}/chats/{messageId}
export interface Message {
  id: string; // Firestore document id (the Android app queried by text+timestamp instead)
  senderId: string;
  text: string;
  timestamp: Date | null;
  replyTo?: string;
  replyText?: string;
  edited: boolean;
  pinned: boolean;
}
