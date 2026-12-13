import { getApps, initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  addDoc,
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyC0_23KyUKoeZsZwgGBnILQsdYDpGeEyQI",
  authDomain: "dr-s-11bd7.firebaseapp.com",
  projectId: "dr-s-11bd7",
  storageBucket: "dr-s-11bd7.firebasestorage.app",
  messagingSenderId: "74834005419",
  appId: "1:74834005419:web:e7c43cda9028a08d0616ee"
};
const app = getApps().find((item) => item.name === "[DEFAULT]") || initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const ADMIN_EMAIL = "dr.seobrad@gmail.com";
const fallbackVisitorIds = new Map();

function addStyles() {
  if (document.getElementById("board-engagement-styles")) return;
  const style = document.createElement("style");
  style.id = "board-engagement-styles";
  style.textContent = `
    .board-engagement { margin-top: 1rem; padding-top: 0.9rem; border-top: 1px solid rgba(148, 163, 184, 0.18); cursor: default; }
    .board-engagement-summary { display: flex; align-items: center; flex-wrap: wrap; gap: 0.8rem; color: #94a3b8; font-size: 0.85rem; }
    .board-engagement-summary button, .board-engagement-form button { border: 1px solid rgba(103, 232, 249, 0.35); border-radius: 999px; padding: 0.35rem 0.75rem; background: rgba(34, 211, 238, 0.08); color: inherit; font: inherit; cursor: pointer; }
    .board-engagement-summary button:hover, .board-engagement-form button:hover { border-color: #67e8f9; color: #67e8f9; }
    .board-engagement-summary button.is-liked { color: #fb7185; border-color: rgba(251, 113, 133, 0.55); }
    .board-engagement-comments { margin-top: 1rem; }
    .board-engagement-form { display: grid; gap: 0.55rem; }
    .board-engagement-form input, .board-engagement-form textarea { width: 100%; box-sizing: border-box; border: 1px solid rgba(148, 163, 184, 0.25); border-radius: 10px; padding: 0.65rem 0.8rem; background: rgba(255,255,255,0.04); color: inherit; font: inherit; }
    .board-engagement-form textarea { min-height: 5rem; resize: vertical; }
    .board-engagement-form button { justify-self: end; color: inherit; }
    .board-engagement-status { min-height: 1.3em; margin: 0.65rem 0; color: #94a3b8; font-size: 0.85rem; }
    .board-engagement-status.error { color: #fca5a5; }
    .board-comment-list { display: grid; gap: 0.65rem; }
    .board-comment { margin: 0; padding: 0.75rem 0; border-top: 1px solid rgba(148, 163, 184, 0.15); }
    .board-comment-meta { display: block; margin-bottom: 0.25rem; color: #94a3b8; font-size: 0.8rem; }
    .board-comment-text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    .board-engagement-empty { margin: 0; color: #94a3b8; font-size: 0.9rem; }
  `;
  document.head.appendChild(style);
}

function getVisitorId(postId, action) {
  const key = `drs-board-${action}-visitor:${postId}`;
  try {
    let id = localStorage.getItem(key);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    if (!fallbackVisitorIds.has(key)) {
      fallbackVisitorIds.set(key, crypto.randomUUID());
    }
    return fallbackVisitorIds.get(key);
  }
}

function hasStoredFlag(key) {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

function storeFlag(key) {
  try {
    localStorage.setItem(key, "true");
  } catch {
    return;
  }
}

function setStatus(statusEl, message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}

function createWidgetMarkup() {
  return `
    <div class="board-engagement-summary">
      <span data-view-count hidden>조회 <strong data-count="views">0</strong></span>
      <button type="button" data-action="like" aria-pressed="false">♥ 좋아요 <strong data-count="likes">0</strong></button>
      <button type="button" data-action="comments" aria-expanded="false">댓글 <strong data-count="comments">0</strong></button>
    </div>
    <p class="board-engagement-status" role="status" aria-live="polite"></p>
    <section class="board-engagement-comments" hidden>
      <form class="board-engagement-form">
        <input name="name" type="text" maxlength="32" placeholder="이름" aria-label="이름" required>
        <textarea name="text" maxlength="1000" placeholder="댓글을 입력하세요" aria-label="댓글을 입력하세요" required></textarea>
        <button type="submit">댓글 등록</button>
      </form>
      <div class="board-comment-list" aria-live="polite"></div>
    </section>
  `;
}

export function initializeBoardEngagement(widget, postId) {
  if (!widget || !postId || widget.dataset.engagementReady === "true") return;
  addStyles();
  widget.dataset.engagementReady = "true";
  widget.innerHTML = createWidgetMarkup();
  widget.addEventListener("click", (event) => event.stopPropagation());

  const viewVisitorId = getVisitorId(postId, "view");
  const likeVisitorId = getVisitorId(postId, "like");
  const viewsRef = collection(db, "posts", postId, "views");
  const likesRef = collection(db, "posts", postId, "likes");
  const commentsRef = collection(db, "posts", postId, "comments");
  const likeButton = widget.querySelector('[data-action="like"]');
  const commentsButton = widget.querySelector('[data-action="comments"]');
  const commentsPanel = widget.querySelector(".board-engagement-comments");
  const commentsForm = widget.querySelector(".board-engagement-form");
  const commentsList = widget.querySelector(".board-comment-list");
  const statusEl = widget.querySelector(".board-engagement-status");
  const viewCount = widget.querySelector("[data-view-count]");
  let unsubscribeComments = null;
  likeButton.disabled = true;

  const updateCount = async (type, collectionRef) => {
    const snapshot = await getCountFromServer(query(collectionRef));
    widget.querySelector(`[data-count="${type}"]`).textContent = snapshot.data().count.toLocaleString();
  };

  onAuthStateChanged(auth, (user) => {
    const isAdmin = Boolean(user && user.email === ADMIN_EMAIL);
    viewCount.hidden = !isAdmin;
    if (isAdmin) {
      updateCount("views", viewsRef).catch((error) => {
        setStatus(statusEl, `조회수를 불러오지 못했습니다: ${error.message}`, true);
      });
    }
  });

  Promise.all([
    updateCount("likes", likesRef),
    updateCount("comments", commentsRef),
    getDoc(doc(likesRef, likeVisitorId))
  ]).then(([, , likeSnapshot]) => {
    if (likeSnapshot.exists()) {
      likeButton.classList.add("is-liked");
      likeButton.setAttribute("aria-pressed", "true");
    } else {
      likeButton.disabled = false;
    }
  }).catch((error) => {
    setStatus(statusEl, `반응 데이터를 불러오지 못했습니다: ${error.message}`, true);
  });

  if (widget.dataset.trackView === "true") {
    const viewedKey = `drs-board-viewed:${postId}`;
    if (!hasStoredFlag(viewedKey)) {
      setDoc(doc(viewsRef, viewVisitorId), { createdAt: serverTimestamp() })
        .then(() => {
          storeFlag(viewedKey);
          if (auth.currentUser && auth.currentUser.email === ADMIN_EMAIL) {
            return updateCount("views", viewsRef);
          }
        })
        .catch((error) => {
          setStatus(statusEl, `조회수를 기록하지 못했습니다: ${error.message}`, true);
        });
    }
  }

  likeButton.addEventListener("click", async () => {
    likeButton.disabled = true;
    try {
      await setDoc(doc(likesRef, likeVisitorId), { createdAt: serverTimestamp() });
      likeButton.classList.add("is-liked");
      likeButton.setAttribute("aria-pressed", "true");
      await updateCount("likes", likesRef);
      setStatus(statusEl, "좋아요를 표시했습니다.");
    } catch (error) {
      likeButton.disabled = false;
      setStatus(statusEl, `좋아요를 표시하지 못했습니다: ${error.message}`, true);
    }
  });

  commentsButton.addEventListener("click", () => {
    const isOpen = commentsButton.getAttribute("aria-expanded") === "true";
    commentsButton.setAttribute("aria-expanded", String(!isOpen));
    commentsPanel.hidden = isOpen;
    if (!isOpen && !unsubscribeComments) {
      const recentComments = query(commentsRef, orderBy("createdAt", "desc"), limit(50));
      unsubscribeComments = onSnapshot(recentComments, (snapshot) => {
        commentsList.replaceChildren();
        if (snapshot.empty) {
          const empty = document.createElement("p");
          empty.className = "board-engagement-empty";
          empty.textContent = "아직 댓글이 없습니다.";
          commentsList.appendChild(empty);
        } else {
          snapshot.forEach((commentSnapshot) => {
            const comment = commentSnapshot.data();
            const row = document.createElement("article");
            row.className = "board-comment";
            const meta = document.createElement("span");
            meta.className = "board-comment-meta";
            const date = comment.createdAt && comment.createdAt.toDate
              ? ` · ${comment.createdAt.toDate().toLocaleString("ko-KR")}`
              : "";
            meta.textContent = `${comment.name || "방문자"}${date}`;
            const text = document.createElement("p");
            text.className = "board-comment-text";
            text.textContent = comment.text || "";
            row.append(meta, text);
            commentsList.appendChild(row);
          });
        }
        updateCount("comments", commentsRef).catch((error) => {
          setStatus(statusEl, `댓글 수를 불러오지 못했습니다: ${error.message}`, true);
        });
      }, (error) => {
        setStatus(statusEl, `댓글을 불러오지 못했습니다: ${error.message}`, true);
      });
    }
  });

  commentsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(commentsForm);
    const name = String(formData.get("name") || "").trim();
    const text = String(formData.get("text") || "").trim();
    if (!name || name.length > 32 || !text || text.length > 1000) {
      setStatus(statusEl, "이름과 댓글을 확인해주세요. (이름 32자, 댓글 1,000자 이내)", true);
      return;
    }

    const submitButton = commentsForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
      await addDoc(commentsRef, { name, text, createdAt: serverTimestamp() });
      commentsForm.elements.text.value = "";
      setStatus(statusEl, "댓글을 등록했습니다.");
    } catch (error) {
      setStatus(statusEl, `댓글을 등록하지 못했습니다: ${error.message}`, true);
    } finally {
      submitButton.disabled = false;
    }
  });
}
