// Serves Firebase Auth's sign-in helper (/__/auth/*, /__/firebase/*) from this
// site's own domain, so Google's account chooser says "continue to
// takamol-apply.pages.dev" instead of the raw Firebase project domain.
// Pattern: https://firebase.google.com/docs/auth/web/redirect-best-practices (option 3)
const FIREBASE_HOST = "gen-lang-client-0664382233.firebaseapp.com";

export async function onRequest({ request }) {
  const url = new URL(request.url);
  url.protocol = "https:";
  url.hostname = FIREBASE_HOST;
  url.port = "";
  return fetch(new Request(url.toString(), request));
}
