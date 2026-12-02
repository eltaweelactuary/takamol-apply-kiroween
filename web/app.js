import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut,
  sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink,
  reauthenticateWithPopup, linkWithPopup,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { FIREBASE_CONFIG, API_BASE } from "./config.js";
import { markdownToDocx, URL_RE, normUrl } from "./docx.js";
import { markdownToPdf, hasArabic } from "./pdf.js";

const auth = getAuth(initializeApp(FIREBASE_CONFIG));
const $ = (id) => document.getElementById(id);

// ───────────── i18n ─────────────
const T = {
  ar: {
    signOut: "خروج", signInGoogle: "ابدأ بحساب Google", signInEmail: "ابعتلي لينك دخول", emailPh: "إيميلك",
    emailSent: "بعتنا لينك الدخول على إيميلك. افتحه من نفس الجهاز.",
    heroTitle: "CV وخطاب تقديم مكتوبين للوظيفة دي بالذات",
    heroSub: "الصق إعلان الوظيفة أو صوّره، وحط الـ CV بتاعك. لجنة من 3 خبراء بتراجع ملفك مقابل الوظيفة وتقولك الفجوات، وبعدين بنكتبلك CV وخطاب تقديم مفصّلين عليها، من غير ما نخترع أي حاجة مش في ملفك.",
    chip1: "أول طلب مجاني", chip2: "من غير كارت", chip3: "عربي وإنجليزي",
    s1t: "1. الوظيفة", s1d: "الصق نص الإعلان أو ارفع لحد 4 صور منه.",
    s2t: "2. لجنة الخبراء", s2d: "Recruiter وHiring Manager وخبير المجال بيقيّموا ملفك: نسبة التوافق، والفجوات، وإزاي تعالجها بأمانة.",
    s3t: "3. ابعت وتابع", s3d: "CV وCover Letter ملفات Word، وإيميل بيتبعت من Gmail بتاعك والمرفقات فيه، وتعرف اتفتح ولا لأ.",
    valueTitle: "ليه يستاهل", vManual: "يدوي",
    vTime: "الوقت لكل وظيفة", vTimeManual: "حوالي 45-60 دقيقة (تقدير)", vTimeApp: "حوالي دقيقتين",
    vTailor: "التفصيل على الإعلان", vTailorManual: "غالبًا CV واحد للكل", vTailorApp: "نسخة لكل وظيفة بكلماتها المفتاحية",
    vReview: "مراجعة قبل التقديم", vReviewManual: "نادرًا", vReviewApp: "3 خبراء في كل طلب",
    valueNote: "ماعندناش أرقام مقاسة عن زيادة نسبة الردود لسه، ومش هنكتب أي رقم قبل ما نقيسه.",
    freeTierNotice: "نسخة تجريبية (Beta): التطبيق شغال حاليًا على الخطة المجانية من Google Gemini، وجوجل ممكن تستخدم النصوص اللي بتتبعت في تحسين منتجاتها. ماتحطش في الـ CV رقم قومي أو عنوان بيتك أو أي بيانات حساسة.",
    newApp: "طلب تقديم جديد", postingLabel: "نص إعلان الوظيفة", postingPh: "الصق الإعلان هنا…",
    imagesLabel: "أو صور الإعلان (لحد 4)", cvLabel: "الـ CV بتاعك (نص)",
    cvPh: "الصق نص الـ CV كامل: الخبرات، والتعليم، والمهارات، والشهادات…",
    cvHint: "انسخ النص من ملف الـ CV (Word أو PDF) والصقه هنا.", rememberCv: "احفظ الـ CV على الجهاز ده بس",
    generate: "اكتبلي الطلب", working: "اللجنة بتراجع والكاتب بيكتب… ده بياخد حوالي دقيقة",
    learnTitle: "خطة تعلّم تقفل الفجوة دي:", weeks: "أسابيع",
    jobsTitle: "دوّر على وظيفة", jobsHint: "دوّر على وظايف عن بُعد متاحة للمتقدمين من أي مكان. اختار وظيفة، وراجع الطلب، ومش هيتبعت غير لما توافق.",
    jobsPh: "مثلًا: data analyst", jobsSearch: "دوّر", jobsLoading: "بندوّر…", jobsNone: "مفيش نتايج. جرّب كلمة أقصر.",
    jobsCredit: "وظايف عن بُعد من Remotive. افتح الإعلان الأصلي قبل ما تقدّم.", jobsUse: "جهّز الطلب", jobsOpen: "الإعلان الأصلي",
    jobsPicked: "الوظيفة اتضافت تحت. حط الـ CV بتاعك ودوس اكتبلي الطلب.",
    fit: "التوافق", gaps: "الفجوات وإزاي تعالجها", panel: "رأي اللجنة", cvOut: "الـ CV المفصّل", clOut: "خطاب التقديم",
    copy: "نسخ", word: "Word", pdf: "PDF", copied: "اتنسخ",
    sendTitle: "ابعت الطلب من Gmail بتاعك", toLabel: "إيميل الشركة أو الـ Recruiter",
    sendBtn: "وافق وابعت (CV + خطاب التقديم)",
    sendHint: "مفيش حاجة بتتبعت غير بعد ما توافق. الإيميل بيطلع باسمك من بريد Takamol والرد بيرجعلك على إيميلك، أو من Gmail بتاعك لو بريد Takamol مش متاح. الإيميل والـ CV فيهم تتبع معلن: سطر صغير بيقول للمستلم إن الفتح والضغطات بتتسجل.",
    confirmSend: (to) => `موافقتك: هيتبعت الطلب لـ ${to} ومعاه الـ CV وخطاب التقديم. الإيميل والروابط فيها تتبع معلن للفتح والضغطات. توافق؟`,
    sending: "بنجهّز المرفقات وبنبعت…", sent: (n) => `اتبعت ومعاه ${n} مرفق. تابعه في جدول المتابعة تحت.`,
    sendsTitle: "متابعة الإيميلات اللي اتبعتت", refresh: "تحديث", hSent: "اتبعت", hOpened: "اتفتح؟", hClicks: "ضغطات اللينكات",
    opened: "اتفتح", notOpened: "لسه", noLinks: "مفيش لينكات", noSends: "لسه مابعتش أي إيميل من هنا.",
    trackNote: "الفتح تقديري: بعض برامج الإيميل بتمنع الصور (فمش هيبان إنه اتفتح)، وبعضها بيحمّلها لوحده (زي Apple Mail). الضغط على اللينكات أدق.",
    pricing: "الباقات", buy: "اشتري", best: "الأكتر طلبًا",
    pStarter: "Starter", pJobhunt: "Job Hunt", pPro: "Pro شهري", pFree: "تجربة مجانية",
    perApp: "طلب", days: "يوم", month: "في الشهر",
    freeLine: "طلب واحد كامل بعد تأكيد الإيميل",
    payInstr: (pkg, amount, handle) => `حوّل ${amount} جنيه على InstaPay للرقم ${handle}، وبعدين اكتب رقم العملية (Reference) تحت. الرصيد بيتضاف بعد المراجعة، عادة في نفس اليوم. الباقة: ${pkg}.`,
    payRef: "رقم العملية", payRefPh: "مثلًا: IPN123456789", paySubmit: "ابعت للمراجعة",
    paySent: "وصلنا طلبك، وهيتراجع قريب.",
    history: "طلباتك السابقة", hJob: "الوظيفة", hDate: "التاريخ", open: "افتح",
    admin: "مدفوعات مستنية المراجعة", hPackage: "الباقة", approve: "موافقة", reject: "رفض",
    deleteAccount: "امسح حسابي وكل بياناتي", confirmDelete: "متأكد؟ هيتمسح الحساب والرصيد وكل الطلبات.",
    credits: (n, trial) => trial ? `معاك تجربة مجانية · ${n} طلب` : `${n} طلب`,
    footer: "Takamol Apply من Takamol AI", privacy: "الخصوصية والشروط",
    errors: {
      no_credits: "خلص رصيدك. اختار باقة من تحت.", trial_cap_reached: "التجارب المجانية خلصت النهارده. جرّب بكرة، أو اختار باقة.",
      bad_request: "راجع المدخلات: الـ CV لازم يبقى 200 حرف على الأقل، ولازم نص الإعلان أو صورة.",
      gemini_failed: "حصل ضغط على الخدمة ومااتخصمش منك حاجة. جرّب تاني بعد دقيقة.",
      unauthorized: "سجّل دخول تاني.", default: "حصل خطأ. جرّب تاني.",
      bad_to: "اكتب إيميل صحيح للشركة.", send_cap_reached: "وصلت لحد 50 إيميل في اليوم. كمّل بكرة.",
      gmail_cancelled: "اتقفلت نافذة جوجل قبل الإذن، فماتبعتش حاجة.",
      gmail_denied: "جوجل مااداش إذن الإرسال. جرّب تاني ووافق على إرسال الإيميل.",
      gmail_other_account: "حساب Gmail ده مربوط بحساب تاني عندنا. ادخل بيه هو، أو اختار حساب تاني.",
      gmail_failed: "Gmail رفض الإرسال، وماتبعتش حاجة. جرّب تاني بعد شوية.",
    },
  },
  en: {
    signOut: "Sign out", signInGoogle: "Start with Google", signInEmail: "Email me a sign-in link", emailPh: "Your email",
    emailSent: "We sent a sign-in link to your email. Open it on this device.",
    heroTitle: "A CV and cover letter written for this exact job",
    heroSub: "Paste or screenshot the job posting and add your CV. A three-expert panel reviews your CV against the job and shows the gaps, then we write a tailored CV and cover letter without inventing anything that is not in your CV.",
    chip1: "First application free", chip2: "No card needed", chip3: "Arabic and English",
    s1t: "1. The job", s1d: "Paste the posting text or upload up to 4 screenshots.",
    s2t: "2. Expert panel", s2d: "A recruiter, the hiring manager and a domain expert score your fit, list the gaps and how to address them honestly.",
    s3t: "3. Send and track", s3d: "CV and cover letter as Word files, sent from your own Gmail with the attachments, and you see whether it was opened.",
    valueTitle: "Why it is worth it", vManual: "Manual",
    vTime: "Time per job", vTimeManual: "About 45-60 minutes (estimate)", vTimeApp: "About 2 minutes",
    vTailor: "Tailored to the posting", vTailorManual: "Usually one CV for all", vTailorApp: "A version per job, with its keywords",
    vReview: "Review before applying", vReviewManual: "Rarely", vReviewApp: "3 experts on every run",
    valueNote: "We do not have measured interview-rate numbers yet, and we will not publish any before we measure them.",
    freeTierNotice: "Beta: the app currently runs on Google Gemini's free tier, and Google may use submitted text to improve its products. Do not include ID numbers, your home address or other sensitive data in your CV.",
    newApp: "New application", postingLabel: "Job posting text", postingPh: "Paste the posting here…",
    imagesLabel: "Or posting screenshots (up to 4)", cvLabel: "Your CV (text)",
    cvPh: "Paste your full CV text: experience, education, skills, certificates…",
    cvHint: "Copy the text from your CV file (Word or PDF) and paste it here.", rememberCv: "Remember my CV on this device only",
    generate: "Write my application", working: "The panel is reviewing and the writer is writing… about a minute",
    learnTitle: "Learning plan to close this gap:", weeks: "weeks",
    jobsTitle: "Find a job", jobsHint: "Search remote jobs open to applicants worldwide. Pick one, review the application, and send it only when you approve.",
    jobsPh: "e.g. data analyst", jobsSearch: "Search", jobsLoading: "Searching…", jobsNone: "No jobs found. Try a shorter search.",
    jobsCredit: "Remote jobs from Remotive. Open the original posting before you apply.", jobsUse: "Prepare application", jobsOpen: "Original posting",
    jobsPicked: "Job added below. Add your CV and press Write my application.",
    fit: "Fit", gaps: "Gaps and how to address them", panel: "Panel review", cvOut: "Tailored CV", clOut: "Cover letter",
    copy: "Copy", word: "Word", pdf: "PDF", copied: "Copied",
    sendTitle: "Send the application from your Gmail", toLabel: "Company or recruiter email",
    sendBtn: "Approve and send (CV + cover letter)",
    sendHint: "Nothing is sent until you approve. The email goes out in your name from the Takamol mail domain and replies come to your own email (or from your own Gmail if Takamol mail is not available). Tracking is disclosed: a short line tells the recipient that opens and link clicks are recorded.",
    confirmSend: (to) => `Your approval: send the application to ${to} with your CV and cover letter? The email and links carry disclosed open and click tracking.`,
    sending: "Preparing attachments and sending…", sent: (n) => `Sent with ${n} attachment(s). Follow it in the tracking table below.`,
    sendsTitle: "Sent emails: opens and clicks", refresh: "Refresh", hSent: "Sent", hOpened: "Opened?", hClicks: "Link clicks",
    opened: "Opened", notOpened: "Not yet", noLinks: "No links", noSends: "You have not sent any email from here yet.",
    trackNote: "Opens are an estimate: some mail apps block images (no open shows) and some load them automatically (such as Apple Mail). Link clicks are more reliable.",
    pricing: "Packages", buy: "Buy", best: "Most popular",
    pStarter: "Starter", pJobhunt: "Job Hunt", pPro: "Pro monthly", pFree: "Free trial",
    perApp: "applications", days: "days", month: "per month",
    freeLine: "One full application after email verification",
    payInstr: (pkg, amount, handle) => `Send EGP ${amount} by InstaPay to ${handle}, then enter the transfer reference below. Credits are added after review, usually the same day. Package: ${pkg}.`,
    payRef: "Transfer reference", payRefPh: "e.g. IPN123456789", paySubmit: "Submit for review",
    paySent: "Received. We will review it shortly.",
    history: "Your applications", hJob: "Job", hDate: "Date", open: "Open",
    admin: "Payments awaiting review", hPackage: "Package", approve: "Approve", reject: "Reject",
    deleteAccount: "Delete my account and data", confirmDelete: "Are you sure? Your account, credits and applications will be deleted.",
    credits: (n, trial) => trial ? `Free trial available · ${n} credits` : `${n} credits`,
    footer: "Takamol Apply by Takamol AI", privacy: "Privacy and terms",
    errors: {
      no_credits: "You are out of credits. Pick a package below.", trial_cap_reached: "Today's free trials are used up. Try tomorrow or pick a package.",
      bad_request: "Check your input: the CV needs at least 200 characters, plus posting text or a screenshot.",
      gemini_failed: "The service is busy and nothing was charged. Try again in a minute.",
      unauthorized: "Please sign in again.", default: "Something went wrong. Try again.",
      bad_to: "Enter a valid company email.", send_cap_reached: "You reached 50 emails today. Continue tomorrow.",
      gmail_cancelled: "The Google window closed before permission was given, so nothing was sent.",
      gmail_denied: "Google did not grant send permission. Try again and allow sending email.",
      gmail_other_account: "That Gmail account is linked to another account here. Sign in with it, or pick a different one.",
      gmail_failed: "Gmail refused the message and nothing was sent. Try again shortly.",
    },
  },
};
let lang = localStorage.getItem("ta_lang") || "ar";
const t = (k) => T[lang][k];

function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  $("langBtn").textContent = lang === "ar" ? "English" : "العربية";
  renderPlans();
  renderAccount();
}
$("langBtn").onclick = () => { lang = lang === "ar" ? "en" : "ar"; localStorage.setItem("ta_lang", lang); applyLang(); };

// ───────────── API ─────────────
async function api(path, opts = {}) {
  const headers = { "content-type": "application/json" };
  if (auth.currentUser) headers.authorization = "Bearer " + (await auth.currentUser.getIdToken());
  const res = await fetch(API_BASE + path, { ...opts, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || "default"), { code: body.error || "default" });
  return body;
}
const errText = (e) => t("errors")[e.code] || t("errors").default;

// ───────────── Job search (R9) ─────────────
// The user picks a job, reviews the prepared application and only then sends it: nothing goes out without approval.
let jobResults = [];
async function searchJobsUi() {
  const q = $("jobQuery").value.trim();
  if (q.length < 2) return;
  $("jobsMsg").textContent = t("jobsLoading");
  $("jobsList").innerHTML = "";
  try {
    const { jobs } = await api("/api/jobs?q=" + encodeURIComponent(q));
    jobResults = jobs;
    $("jobsMsg").textContent = jobs.length ? t("jobsCredit") : t("jobsNone");
    $("jobsList").innerHTML = jobs.map((j, i) =>
      `<div class="job"><b>${esc(j.title)}</b> · ${esc(j.company)} <span class="hint">· ${esc(j.location)} · ${esc(j.published)}</span>` +
      `<div class="hint">${esc(j.snippet)}…</div>` +
      `<button class="btn small" data-job="${i}">${esc(t("jobsUse"))}</button> ` +
      `<a href="${esc(j.url)}" target="_blank" rel="noopener">${esc(t("jobsOpen"))}</a></div>`).join("");
  } catch (e) { $("jobsMsg").textContent = errText(e); }
}
$("jobSearchBtn").onclick = searchJobsUi;
$("jobQuery").addEventListener("keydown", (e) => { if (e.key === "Enter") searchJobsUi(); });
$("jobsList").addEventListener("click", (e) => {
  const i = e.target?.dataset?.job;
  if (i === undefined) return;
  const j = jobResults[+i];
  $("postingText").value = `${j.title} - ${j.company} (${j.location})\nApply: ${j.url}\n\n${j.posting}`;
  $("postingText").scrollIntoView({ behavior: "smooth", block: "center" });
  $("jobsMsg").textContent = t("jobsPicked");
});

// ───────────── Auth ─────────────
$("googleBtn").onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch((e) => alert(e.message));
$("emailBtn").onclick = async () => {
  const email = $("emailInput").value.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return;
  await sendSignInLinkToEmail(auth, email, { url: location.origin + location.pathname, handleCodeInApp: true });
  localStorage.setItem("ta_email", email);
  $("emailSent").classList.remove("hidden");
};
if (isSignInWithEmailLink(auth, location.href)) {
  const email = localStorage.getItem("ta_email") || prompt(t("emailPh"));
  if (email) signInWithEmailLink(auth, email, location.href).then(() => history.replaceState(null, "", location.pathname));
}
$("signOutBtn").onclick = () => signOut(auth);

let state = { account: null, runs: [], isAdmin: false, packages: null, instapay: "", tier: "paid", current: null, images: [] };

onAuthStateChanged(auth, async (user) => {
  $("landing").classList.toggle("hidden", !!user);
  $("app").classList.toggle("hidden", !user);
  $("signOutBtn").classList.toggle("hidden", !user);
  $("balance").classList.toggle("hidden", !user);
  if (!user) return;
  $("cvText").value = localStorage.getItem("ta_cv") || "";
  await refresh();
});

async function refresh() {
  const me = await api("/api/me");
  Object.assign(state, { account: me.account, runs: me.runs, isAdmin: me.isAdmin });
  renderAccount();
  renderHistory();
  loadSends();
  if (state.isAdmin) loadAdmin();
}

async function loadPackages() {
  const p = await api("/api/packages");
  Object.assign(state, { packages: p.packages, instapay: p.instapay, tier: p.geminiTier, directSend: p.directSend === true });
  $("tierNotice").classList.toggle("hidden", state.tier !== "free");
  renderPlans();
}

function renderAccount() {
  if (!state.account) return;
  $("balance").textContent = t("credits")(state.account.credits, state.account.freeTrialAvailable);
}

// ───────────── Images (resized client-side to keep requests small) ─────────────
$("images").onchange = async (ev) => {
  const files = [...ev.target.files].slice(0, 4);
  state.images = await Promise.all(files.map(resizeImage));
  $("thumbs").innerHTML = "";
  state.images.forEach((img) => {
    const el = document.createElement("img");
    el.src = "data:" + img.mimeType + ";base64," + img.data;
    $("thumbs").appendChild(el);
  });
};
function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      resolve({ mimeType: "image/jpeg", data: c.toDataURL("image/jpeg", 0.85).split(",")[1] });
      URL.revokeObjectURL(img.src);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// ───────────── Generate ─────────────
$("generateBtn").onclick = async () => {
  const cvText = $("cvText").value.trim();
  const postingText = $("postingText").value.trim();
  if ($("rememberCv").checked) localStorage.setItem("ta_cv", cvText); else localStorage.removeItem("ta_cv");
  $("genError").classList.add("hidden");
  $("generateBtn").disabled = true;
  $("genStatus").innerHTML = '<span class="spinner"></span> ' + t("working");
  try {
    const out = await api("/api/generate", { method: "POST", body: JSON.stringify({ cvText, postingText, images: state.images }) });
    state.account = out.account; renderAccount();
    showResult(out);
    await refresh();
  } catch (e) {
    $("genError").textContent = errText(e);
    $("genError").classList.remove("hidden");
    if (e.code === "no_credits" || e.code === "trial_cap_reached") $("pricing").scrollIntoView({ behavior: "smooth" });
  } finally {
    $("generateBtn").disabled = false;
    $("genStatus").textContent = "";
  }
};

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Learning plan per gap: the model gives only a topic; we build search links to known free/low-cost
// platforms, so no course URL is ever invented.
const LEARN_SITES = [
  ["Coursera", (q) => "https://www.coursera.org/search?query=" + encodeURIComponent(q)],
  ["edX", (q) => "https://www.edx.org/search?q=" + encodeURIComponent(q)],
  ["Maharah Tech", (q) => "https://maharatech.gov.eg/course/search.php?search=" + encodeURIComponent(q)],
  ["YouTube", (q) => "https://www.youtube.com/results?search_query=" + encodeURIComponent(q + " course")],
];
function learnHtml(items) {
  const list = (Array.isArray(items) ? items : []).filter((x) => x && x.topic).slice(0, 2);
  if (!list.length) return "";
  return `<div class="learn"><b>${esc(t("learnTitle"))}</b>` + list.map((x) => {
    const weeks = Number.isFinite(+x.weeks) && +x.weeks > 0 ? ` · ~${Math.round(+x.weeks)} ${esc(t("weeks"))}` : "";
    const links = LEARN_SITES.map(([n, u]) => `<a href="${esc(u(x.topic))}" target="_blank" rel="noopener">${n}</a>`).join(" · ");
    return `<div class="learn-item">${esc(x.topic)} <span class="hint">(${esc(x.kind || "course")}${weeks})</span><br>${links}</div>`;
  }).join("") + `</div>`;
}

function showResult(out) {
  state.current = out;
  const p = out.panel || {}, job = p.job || {}, d = out.documents || {};
  $("resJob").textContent = [job.title, job.company].filter(Boolean).join(" · ");
  $("resSummary").textContent = p.fit_summary || "";
  $("resScore").textContent = Number.isFinite(p.fit_score) ? Math.round(p.fit_score) + "%" : "–";
  $("resGaps").innerHTML = (p.gaps || []).map((g) =>
    `<p><span class="pill ${g.status === "missing" ? "missing" : "weak"}">${esc(g.status)}</span> <b>${esc(g.requirement)}</b><br><span class="hint">${esc(g.advice)}</span></p>` +
    learnHtml(g.learn)
  ).join("") || "–";
  $("resExperts").innerHTML = (p.experts || []).map((x) =>
    `<p><b>${esc(x.role)}</b>: ${esc(x.verdict)}</p><ul>${(x.notes || []).map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`
  ).join("");
  $("resCv").textContent = d.cv_markdown || "";
  $("resCl").textContent = d.cover_letter || "";
  // Prefill the recipient with the first email address found in the posting text.
  const found = ($("postingText").value.match(/[^\s@<>(),;:"']+@[^\s@<>(),;:"']+\.[A-Za-z]{2,}/) || [])[0];
  $("toEmail").value = found || "";
  $("emailPreview").textContent = (d.email_subject ? d.email_subject + "\n\n" : "") + (d.email_body || "");
  $("sendMsg").textContent = "";
  $("result").classList.remove("hidden");
  $("result").scrollIntoView({ behavior: "smooth" });
}

// Minimal Markdown -> HTML for Word/PDF export (headings, bullets, bold).
function mdToHtml(md) {
  const lines = esc(md).split(/\r?\n/);
  let html = "", inList = false;
  for (const raw of lines) {
    const line = raw.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    const li = line.match(/^\s*[-*•]\s+(.*)$/);
    if (li) { if (!inList) { html += "<ul>"; inList = true; } html += `<li>${li[1]}</li>`; continue; }
    if (inList) { html += "</ul>"; inList = false; }
    if (h) html += `<h${h[1].length}>${h[2]}</h${h[1].length}>`;
    else if (line.trim()) html += `<p>${line}</p>`;
  }
  return html + (inList ? "</ul>" : "");
}
const docText = (which) => which === "cv" ? state.current?.documents?.cv_markdown || "" : state.current?.documents?.cover_letter || "";
const docHtml = (which) => `<html><head><meta charset="utf-8"><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.4;color:#111}h1{font-size:18pt;color:#043361;margin:0 0 4pt}h2{font-size:13pt;color:#043361;border-bottom:1px solid #EBAB41;margin:12pt 0 4pt}h3{font-size:11.5pt;margin:8pt 0 2pt}ul{margin:2pt 0 6pt 16pt}p{margin:2pt 0}</style></head><body>${mdToHtml(docText(which))}</body></html>`;

document.querySelectorAll("[data-copy]").forEach((b) => b.onclick = async () => {
  await navigator.clipboard.writeText(docText(b.dataset.copy));
  const old = b.textContent; b.textContent = t("copied"); setTimeout(() => (b.textContent = old), 1200);
});
const slug = (s) => String(s || "").normalize("NFKD").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
function docFileName(which) {
  const job = state.current?.panel?.job || {};
  const tag = slug(job.company) || slug(job.title);
  return (which === "cv" ? "CV" : "Cover_Letter") + (tag ? "_" + tag : "") + ".docx";
}
function docxBlob(which, linkMap = null) {
  return markdownToDocx(docText(which), { title: which === "cv" ? "CV" : "Cover Letter", linkMap });
}
document.querySelectorAll("[data-word]").forEach((b) => b.onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(docxBlob(b.dataset.word));
  a.download = docFileName(b.dataset.word);
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
});

// ───────────── Send from the user's own Gmail, with tracking ─────────────
// The Gmail token stays in this tab's memory only; it is never sent to our server.
let gmail = { token: null, exp: 0 };
async function gmailToken(force = false) {
  if (!force && gmail.token && Date.now() < gmail.exp) return gmail.token;
  const provider = new GoogleAuthProvider();
  provider.addScope("https://www.googleapis.com/auth/gmail.send");
  const hasGoogle = auth.currentUser.providerData.some((p) => p.providerId === "google.com");
  const res = hasGoogle ? await reauthenticateWithPopup(auth.currentUser, provider) : await linkWithPopup(auth.currentUser, provider);
  const token = GoogleAuthProvider.credentialFromResult(res)?.accessToken;
  if (!token) throw Object.assign(new Error("gmail_denied"), { code: "gmail_denied" });
  gmail = { token, exp: Date.now() + 50 * 60000 };
  return token;
}

const b64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const b64Utf8 = (str) => b64(new TextEncoder().encode(str));
const wrap76 = (s) => s.replace(/.{1,76}/g, "$&\r\n");
const encHeader = (s) => /^[\x20-\x7E]*$/.test(s) ? s : "=?UTF-8?B?" + b64Utf8(s) + "?=";

function collectLinks() {
  const d = state.current?.documents || {};
  const all = [d.email_body, d.cv_markdown, d.cover_letter].join("\n").match(URL_RE) || [];
  return [...new Set(all)].slice(0, 20);
}
const DISCLOSURE = "Sent with Takamol Apply on the candidate's behalf. This email and the attached CV use open and link-click tracking so the candidate knows the application was received. No other data about you is collected. Privacy: https://takamol-apply.pages.dev/privacy.html";
const DOC_FOOTER = "Links in this document are tracked by Takamol Apply so the candidate knows they were opened.";
async function buildFiles(linkMap) {
  const d = state.current?.documents || {};
  const out = [];
  for (const which of ["cv", "cl"]) {
    if (which === "cl" && !(d.cover_letter || "").trim()) continue;
    if (hasArabic(docText(which))) out.push({ name: docFileName(which), blob: docxBlob(which, linkMap) });
    else out.push({ name: docFileName(which).replace(/\.docx$/, ".pdf"), blob: await markdownToPdf(docText(which), { linkMap, footer: DOC_FOOTER }) });
  }
  return out;
}
function bodyHtml(text, linkMap, pixel) {
  let html = "", last = 0;
  for (const m of text.matchAll(URL_RE)) {
    html += esc(text.slice(last, m.index));
    html += `<a href="${esc(linkMap[m[0]] || normUrl(m[0]))}">${esc(m[0])}</a>`;
    last = m.index + m[0].length;
  }
  html += esc(text.slice(last));
  const dir = /[\u0600-\u06FF]/.test(text) ? "rtl" : "ltr";
  return `<div dir="${dir}" style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">${html.replace(/\r?\n/g, "<br>")}</div>` +
    `<p style="font-family:Arial,sans-serif;font-size:11px;color:#777;border-top:1px solid #ddd;padding-top:6px;margin-top:18px">${esc(DISCLOSURE)}</p>` +
    `<img src="${pixel}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0">`;
}
async function buildMime({ to, subject, text, html, files }) {
  const boundary = "mix_" + crypto.randomUUID(), alt = "alt_" + crypto.randomUUID();
  let m = `To: ${to}\r\nSubject: ${encHeader(subject)}\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="${boundary}"\r\n\r\n`;
  m += `--${boundary}\r\nContent-Type: multipart/alternative; boundary="${alt}"\r\n\r\n`;
  m += `--${alt}\r\nContent-Type: text/plain; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(b64Utf8(text))}`;
  m += `--${alt}\r\nContent-Type: text/html; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(b64Utf8(html))}`;
  m += `--${alt}--\r\n`;
  for (const f of files) {
    const data = b64(new Uint8Array(await f.blob.arrayBuffer()));
    m += `--${boundary}\r\nContent-Type: ${f.blob.type}; name="${f.name}"\r\nContent-Disposition: attachment; filename="${f.name}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(data)}`;
  }
  return m + `--${boundary}--\r\n`;
}
async function gmailSend(raw) {
  const rawB64 = b64Utf8(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { authorization: "Bearer " + (await gmailToken(attempt > 0)), "content-type": "application/json" },
      body: JSON.stringify({ raw: rawB64 }),
    });
    if (res.ok) return res.json();
    if (res.status === 401 && attempt === 0) continue;
    const err = await res.json().catch(() => ({}));
    console.warn("gmail send failed", res.status, err?.error?.message);
    throw Object.assign(new Error("gmail_failed"), { code: res.status === 403 ? "gmail_denied" : "gmail_failed" });
  }
}

$("sendBtn").onclick = async () => {
  const to = $("toEmail").value.trim();
  const d = state.current?.documents || {};
  $("sendMsg").className = "hint";
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(to)) { $("sendMsg").textContent = t("errors").bad_to; return; }
  if (!confirm(t("confirmSend")(to))) return;
  $("sendBtn").disabled = true;
  $("sendMsg").innerHTML = '<span class="spinner"></span> ' + t("sending");
  let prepared = null;
  try {
    if (!state.directSend) await gmailToken(); // ask for Gmail permission first, so a refusal does not leave a record behind
    const links = collectLinks();
    prepared = await api("/api/sends", { method: "POST", body: JSON.stringify({ to, subject: d.email_subject || "", runId: state.current?.id || null, links: links.map(normUrl) }) });
    const linkMap = Object.fromEntries(links.map((u, i) => [u, prepared.links[i]]));
    const text = (d.email_body || "").replace(URL_RE, (u) => linkMap[u] || u) + "\n\n--\n" + DISCLOSURE;
    const files = await buildFiles(linkMap);
    const subject = d.email_subject || "Job application";
    const html = bodyHtml(d.email_body || "", linkMap, prepared.pixel);
    if (state.directSend) {
      const attachments = [];
      for (const f of files) attachments.push({ filename: f.name, content: b64(new Uint8Array(await f.blob.arrayBuffer())) });
      await api(`/api/sends/${prepared.id}/deliver`, { method: "POST", body: JSON.stringify({ approved: true, subject, text, html, attachments }) });
    } else {
      await gmailSend(await buildMime({ to, subject, text, html, files }));
      await api(`/api/sends/${prepared.id}/result`, { method: "POST", body: JSON.stringify({ ok: true }) });
    }
    $("sendMsg").className = "hint ok";
    $("sendMsg").textContent = t("sent")(files.length);
    loadSends();
  } catch (e) {
    if (prepared && !state.directSend) api(`/api/sends/${prepared.id}/result`, { method: "POST", body: JSON.stringify({ ok: false }) }).catch(() => {});
    $("sendMsg").className = "error";
    $("sendMsg").textContent = e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request"
      ? t("errors").gmail_cancelled
      : e.code === "auth/credential-already-in-use" ? t("errors").gmail_other_account
      : (t("errors")[e.code] || t("errors").gmail_failed);
  } finally {
    $("sendBtn").disabled = false;
  }
};

// ───────────── Sent emails: opens and clicks ─────────────
const fmtTime = (ms) => ms ? new Date(ms).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short" }) : "–";
async function loadSends() {
  try {
    const { sends } = await api("/api/sends");
    $("sendsRows").innerHTML = sends.map((s) => `
      <tr><td>${esc([s.job_title, s.company].filter(Boolean).join(" · ") || s.subject)}<br><span class="hint">${esc(s.to_email)}</span></td>
      <td>${fmtTime(s.sent_at)}</td>
      <td>${s.open_count ? `<span class="pill ok">${t("opened")} ×${s.open_count}</span><br><span class="hint">${fmtTime(s.first_open_at)}</span>` : `<span class="hint">${t("notOpened")}</span>`}</td>
      <td>${s.links.length ? s.links.map((l) => `<div><b>${l.clicks}</b> · <span class="hint" dir="ltr">${esc(l.url.replace(/^https?:\/\//, "").slice(0, 45))}</span></div>`).join("") : `<span class="hint">${t("noLinks")}</span>`}</td></tr>`
    ).join("") || `<tr><td colspan="4" class="hint">${t("noSends")}</td></tr>`;
  } catch { /* table stays as is */ }
}
$("sendsRefresh").onclick = loadSends;
document.querySelectorAll("[data-print]").forEach((b) => b.onclick = () => {
  const w = window.open("", "_blank");
  w.document.write(docHtml(b.dataset.print));
  w.document.close(); w.focus(); w.print();
});

// ───────────── Pricing + InstaPay ─────────────
let selectedPkg = null;
function renderPlans() {
  if (!state.packages) return;
  const names = { starter: t("pStarter"), jobhunt: t("pJobhunt"), pro: t("pPro") };
  const free = `<div class="plan"><b>${t("pFree")}</b><div class="price">0</div><ul><li>${t("freeLine")}</li></ul></div>`;
  $("plans").innerHTML = free + Object.entries(state.packages).map(([key, p]) => `
    <div class="plan ${key === "jobhunt" ? "best" : ""}">
      ${key === "jobhunt" ? `<span class="pill tag">${t("best")}</span>` : ""}
      <b>${names[key]}</b>
      <div class="price">${p.amountEgp} <small style="font-size:14px">EGP</small></div>
      <ul><li>${p.credits} ${t("perApp")}</li><li>${key === "pro" ? t("month") : p.days + " " + t("days")}</li>
      <li>≈ ${Math.round(p.amountEgp / p.credits)} EGP / ${t("perApp")}</li></ul>
      <button class="btn" type="button" data-buy="${key}">${t("buy")}</button>
    </div>`).join("");
  document.querySelectorAll("[data-buy]").forEach((b) => b.onclick = () => {
    selectedPkg = b.dataset.buy;
    const p = state.packages[selectedPkg];
    $("payInstructions").textContent = t("payInstr")(names[selectedPkg], p.amountEgp, state.instapay);
    $("payBox").classList.remove("hidden");
    $("payMsg").textContent = "";
  });
}
$("paySubmit").onclick = async () => {
  try {
    await api("/api/payments", { method: "POST", body: JSON.stringify({ package: selectedPkg, reference: $("payRef").value.trim() }) });
    $("payMsg").textContent = t("paySent"); $("payRef").value = "";
  } catch (e) { $("payMsg").textContent = errText(e); }
};

// ───────────── History ─────────────
function renderHistory() {
  $("historyRows").innerHTML = state.runs.filter((r) => r.status === "ok").map((r) => `
    <tr><td>${esc([r.job_title, r.company].filter(Boolean).join(" · "))}</td><td>${r.fit_score ?? "–"}%</td>
    <td>${new Date(r.created_at).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB")}</td>
    <td><button class="btn-ghost" type="button" data-run="${r.id}">${t("open")}</button></td></tr>`).join("");
  document.querySelectorAll("[data-run]").forEach((b) => b.onclick = async () => {
    try { showResult({ id: b.dataset.run, ...(await api("/api/runs/" + b.dataset.run)) }); } catch (e) { alert(errText(e)); }
  });
}

// ───────────── Admin ─────────────
async function loadAdmin() {
  $("adminCard").classList.remove("hidden");
  const { payments } = await api("/api/admin/payments");
  $("adminRows").innerHTML = payments.map((p) => `
    <tr><td>${esc(p.email)}</td><td>${esc(p.package)}</td><td>${p.amount_egp}</td><td>${esc(p.reference)}</td>
    <td class="row"><button class="btn" type="button" data-approve="${p.id}">${t("approve")}</button>
    <button class="btn-ghost" type="button" data-reject="${p.id}">${t("reject")}</button></td></tr>`).join("");
  document.querySelectorAll("[data-approve]").forEach((b) => b.onclick = async () => { await api(`/api/admin/payments/${b.dataset.approve}/approve`, { method: "POST" }); loadAdmin(); });
  document.querySelectorAll("[data-reject]").forEach((b) => b.onclick = async () => { await api(`/api/admin/payments/${b.dataset.reject}/reject`, { method: "POST" }); loadAdmin(); });
}

// ───────────── Delete account ─────────────
$("deleteBtn").onclick = async () => {
  if (!confirm(t("confirmDelete"))) return;
  await api("/api/me", { method: "DELETE" });
  localStorage.removeItem("ta_cv");
  await signOut(auth);
};

applyLang();
loadPackages().catch(() => {});
