// =====================================================================
// Smart Shop Management Pro — Google Sign-In ও মেমোরি-অনলি টোকেন ম্যানেজার
// নিরাপত্তা নীতি: Access Token কখনোই localStorage বা sessionStorage-এ
// সংরক্ষণ করা হয় না; শুধুমাত্র RAM (মেমোরি)-এ রাখা হয়।
// =====================================================================
import {initializeApp, getApps} from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User as FirebaseUser,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// শুধুমাত্র এই অ্যাপের তৈরি Google Sheet অ্যাক্সেস করার ন্যূনতম স্কোপসমূহ
export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets',
] as const;

// Firebase অ্যাপ একবারই ইনিশিয়ালাইজ করা
const firebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);

// GoogleAuthProvider কনফিগারেশন (ন্যূনতম স্কোপসহ)
const provider = new GoogleAuthProvider();
GOOGLE_SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({prompt: 'select_account'});

// ইন-মেমোরি অ্যাক্সেস টোকেন ক্যাশ (পেজ রিফ্রেশে নিরাপদে রিসেট হয়)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

// অ্যাপ লোড হলে অথ স্টেট পর্যবেক্ষণ করা
export function initGoogleAuth(
  onAuthSuccess?: (user: FirebaseUser, token: string) => void,
  onAuthFailure?: () => void,
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        // টোকেন মেমোরিতে না থাকলে পুনরায় Google Sign-In প্রয়োজন
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

// পপআপের মাধ্যমে Google Sign-In (অবশ্যই বাটন ক্লিক থেকে কল করতে হবে)
export async function googleSignIn(): Promise<{user: FirebaseUser; accessToken: string}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google access token পাওয়া যায়নি। আবার চেষ্টা করুন।');
    }
    cachedAccessToken = credential.accessToken;
    return {user: result.user, accessToken: cachedAccessToken};
  } finally {
    isSigningIn = false;
  }
}

// মেমোরি থেকে বর্তমান Access Token পড়া
export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

// Google অ্যাকাউন্ট থেকে সাইন-আউট ও মেমোরি টোকেন পরিষ্কার করা
export async function googleSignOut(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}
