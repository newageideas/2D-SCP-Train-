import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface LeadRecord {
  id: string;
  email: string;
  consent: boolean;
  timestamp: string;
}

const UNLOCKED_KEY = 'nightline05_email_completed';

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const EMAIL_MIN_LENGTH = 5;
export const EMAIL_MAX_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const COMMON_DOMAIN_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmal.com': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'hotmial.com': 'hotmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outloo.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'iclod.com': 'icloud.com',
  'icoud.com': 'icloud.com',
  'icloud.con': 'icloud.com',
  'protonmial.com': 'protonmail.com',
};

export function normalizeEmail(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toLowerCase().slice(0, EMAIL_MAX_LENGTH);
}

export function isValidEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  if (normalized.length < EMAIL_MIN_LENGTH || normalized.length > EMAIL_MAX_LENGTH) return false;
  if (normalized.includes('..')) return false;
  return EMAIL_PATTERN.test(normalized);
}

/** Suggests a one-tap correction for common email domain typos without blocking custom domains. */
export function getEmailTypoSuggestion(raw: string): string | null {
  const normalized = normalizeEmail(raw);
  const atIndex = normalized.lastIndexOf('@');
  if (atIndex <= 0) return null;
  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);
  const fix = COMMON_DOMAIN_TYPOS[domain];
  return fix ? `${local}@${fix}` : null;
}

export function hasCompletedEmailGate(): boolean {
  try {
    return window.localStorage.getItem(UNLOCKED_KEY) === 'true';
  } catch {
    return false;
  }
}

export async function saveLead(email: string, consent: boolean): Promise<LeadRecord> {
  const normalizedEmail = normalizeEmail(email);
  if (!isValidEmail(normalizedEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!consent) {
    throw new Error('Please tick the box above to unlock the key and continue.');
  }

  const path = 'leads';
  let docId = '';
  try {
    const docRef = await addDoc(collection(db, path), {
      email: normalizedEmail,
      consent: true,
      timestamp: serverTimestamp(),
    });
    docId = docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  try {
    window.localStorage.setItem(UNLOCKED_KEY, 'true');
  } catch {
    // Ignore restricted storage in private browsing
  }

  return {
    id: docId,
    email: normalizedEmail,
    consent: true,
    timestamp: new Date().toISOString(),
  };
}
