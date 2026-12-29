// Sign-in for the game, through Firebase Authentication in the owner's own Firebase project ("aviator-air-combat").
// main.js loads this on demand. If it cannot load (offline, a blocked network, the Claude artifact copy) the game falls back to a pilot record kept on the device.
// The values in CONFIG identify the project to Google; they are public by design and are not secrets. Who may sign in from where is set in the Firebase console (Authentication > Settings > Authorized domains).
const CONFIG = { apiKey: 'AIzaSyBuF7R5lBxpdZcSJfAuvGtIvgz-Kqn8lSU', authDomain: 'aviator-air-combat.firebaseapp.com', projectId: 'aviator-air-combat', storageBucket: 'aviator-air-combat.firebasestorage.app', messagingSenderId: '726241368850', appId: '1:726241368850:web:4052212cd7a4322ab431cb' };
const BASE = 'https://www.gstatic.com/firebasejs/11.10.0/', OWNER = '51f1e5ff6492e42b1980c645939242bff3598777c1d7c7a307107ad214fddf73';   // OWNER: SHA-256 of the owner's email address, so the address itself is not published
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
export const WHY = { 'auth/invalid-credential': 'That email and password do not match.', 'auth/wrong-password': 'That email and password do not match.', 'auth/user-not-found': 'That email and password do not match.', 'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
  'auth/weak-password': 'Use at least 6 characters for the password.', 'auth/invalid-email': 'That does not look like an email address.', 'auth/missing-password': 'Type a password.', 'auth/missing-email': 'Type your email address.', 'auth/popup-blocked': 'The browser blocked the sign-in window. Allow pop-ups for this site and try again.',
  'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/too-many-requests': 'Too many tries. Wait a few minutes.', 'auth/network-request-failed': 'No connection to the sign-in service.', 'auth/requires-recent-login': 'For safety, sign out, sign in again, then delete the account.' };
export async function startAccount(onUser) {   // onUser(null) when signed out, onUser({ uid, email, name, verified, admin }) when signed in; returns what the menus can do
  const [{ initializeApp }, A] = await Promise.all([import(BASE + 'firebase-app.js'), import(BASE + 'firebase-auth.js')]), auth = A.getAuth(initializeApp(CONFIG));
  const tell = async u => onUser(u ? { uid: u.uid, email: u.email || '', name: u.displayName || '', verified: !!u.emailVerified, admin: !!u.emailVerified && await sha((u.email || '').toLowerCase()) === OWNER } : null);   // only an address its owner has proved is theirs can be the owner
  A.onAuthStateChanged(auth, tell);
  return { google: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()), signIn: (email, pass) => A.signInWithEmailAndPassword(auth, email, pass),
    signUp: async (email, pass) => { const c = await A.createUserWithEmailAndPassword(auth, email, pass); await A.sendEmailVerification(c.user); await tell(c.user); },
    reset: email => A.sendPasswordResetEmail(auth, email), resend: () => A.sendEmailVerification(auth.currentUser), check: async () => { await auth.currentUser?.reload(); await tell(auth.currentUser); },
    out: () => A.signOut(auth), remove: () => A.deleteUser(auth.currentUser) };
}
