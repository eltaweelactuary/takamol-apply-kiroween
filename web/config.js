// Public Firebase web config (identifies the project; it is not a secret).
// Access is enforced by the Worker, which verifies every ID token.
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAzE9lUwQl2iZDWlV5NCyxe3gr9DOKfIFc",
  // Switch to "takamol-apply.pages.dev" (proxied by functions/__/[[path]].js) once
  // https://takamol-apply.pages.dev/__/auth/handler is an authorized redirect URI
  // on the project's OAuth web client; until then Google would refuse the redirect.
  authDomain: "gen-lang-client-0664382233.firebaseapp.com",
  projectId: "gen-lang-client-0664382233",
  appId: "1:1011709994936:web:01e9a7c06202d00686514d",
};

export const API_BASE = "https://takamol-apply-api.atomiceltaweel.workers.dev";
