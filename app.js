import Lenis from "lenis";

const STORAGE_KEY = "learnlyt-items-v1";
const STREAK_KEY = "learnlyt-review-days-v1";
const QUIZ_SCORES_KEY = "learnlyt-quiz-scores-v1";
const CUSTOM_QUIZZES_KEY = "learnlyt-custom-quizzes-v1";

function generateId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function isoDaysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

function createStarterItems() {
  return [
    {
      id: "demo-1111-4111-8111-000000000001",
      title: "Binary Search",
      content: "Divide and conquer search on sorted arrays in `O(log n)` time.\n\n```python\ndef binary_search(arr, target):\n    lo, hi = 0, len(arr) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if arr[mid] == target:\n            return mid\n        lo, hi = (mid + 1, hi) if arr[mid] < target else (lo, mid - 1)\n    return -1\n```",
      category: "Algorithms",
      tags: ["searching", "divide-and-conquer"],
      difficulty: "Medium",
      status: "Learning",
      reviewCount: 2,
      createdAt: isoDaysAgo(6),
      lastReviewedAt: isoDaysAgo(4)
    },
    {
      id: "demo-1111-4111-8111-000000000002",
      title: "List Comprehension",
      content: "Concise Python syntax for building lists from iterables:\n`[expr for x in iterable if condition]`\n\nExample: `squares = [x * x for x in range(10) if x % 2 == 0]`",
      category: "Python",
      tags: ["syntax", "lists"],
      difficulty: "Easy",
      status: "New",
      reviewCount: 0,
      createdAt: isoDaysAgo(1),
      lastReviewedAt: null
    },
    {
      id: "demo-1111-4111-8111-000000000003",
      title: "Euler Totient Function",
      content: "Counts positive integers up to `n` that are relatively prime to `n`, denoted `phi(n)`.\nFor a prime `p`, `phi(p) = p - 1`.",
      category: "Maths",
      tags: ["number-theory", "primes"],
      difficulty: "Hard",
      status: "New",
      reviewCount: 0,
      createdAt: isoDaysAgo(2),
      lastReviewedAt: null
    },
    {
      id: "demo-1111-4111-8111-000000000004",
      title: "HTTP Idempotency",
      content: "An HTTP method is idempotent if making multiple identical requests has the same effect as making a single request.\n`GET`, `PUT`, and `DELETE` are idempotent; `POST` is generally not.",
      category: "Web",
      tags: ["http", "rest"],
      difficulty: "Easy",
      status: "Mastered",
      reviewCount: 5,
      createdAt: isoDaysAgo(14),
      lastReviewedAt: isoDaysAgo(2)
    }
  ];
}

let items = [];
let currentPage = "dashboard";
let toastTimer;
const revealedRecallIds = new Set();

const pageContent = document.querySelector("#page-content");
const modalRoot = document.querySelector("#modal-root");
const toastRegion = document.querySelector("#toast-region");

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function formatInlineSegment(rawSegment) {
  let html = escapeHtml(rawSegment);
  html = html.replace(/`([^`\n]+)`/g, '<code class="note-inline-code">$1</code>');
  html = html.replace(/\{\{([^}\n]+)\}\}/g, '<span class="cloze-span">$1</span>');
  html = html.replace(/\[\[([^\]\n]+)\]\]/g, (_, title) => `<button type="button" class="wiki-link" data-wiki-title="${title}">${title}</button>`);
  html = html.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  const lines = html.split(/\r?\n/);
  const out = [];
  let inList = false;
  for (const line of lines) {
    const bullet = line.match(/^\s*[-*]\s+(.+)$/);
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (bullet) {
      if (!inList) { out.push('<ul class="note-list">'); inList = true; }
      out.push(`<li>${bullet[1]}</li>`);
    } else {
      if (inList) { out.push("</ul>"); inList = false; }
      if (heading) {
        out.push(`<div class="note-h">${heading[2]}</div>`);
      } else {
        out.push(line);
      }
    }
  }
  if (inList) out.push("</ul>");
  return out.join("<br>").replace(/<br>(<ul|<\/ul>|<div class="note-h">)/g, "$1").replace(/(<\/ul>|<\/div>)<br>/g, "$1");
}

function formatNoteContent(rawText) {
  const text = String(rawText ?? "");
  const parts = [];
  const fenceRegex = /```(?:[a-zA-Z0-9_-]+)?\r?\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;
  while ((match = fenceRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(formatInlineSegment(text.slice(lastIndex, match.index)));
    }
    const codeBody = escapeHtml(match[1].replace(/\r?\n$/, ""));
    parts.push(`<pre class="note-code-block"><code>${codeBody}</code></pre>`);
    lastIndex = fenceRegex.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push(formatInlineSegment(text.slice(lastIndex)));
  }
  return parts.join("");
}

function normalizeLegacyItem(raw) {
  const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `legacy-${raw.id ?? generateId()}`;
  const createdRaw = raw.createdAt || raw.date_added;
  const createdDate = createdRaw && !Number.isNaN(Date.parse(createdRaw)) ? new Date(createdRaw).toISOString() : new Date().toISOString();
  let lastReviewedAt = null;
  if (raw.lastReviewedAt && !Number.isNaN(Date.parse(raw.lastReviewedAt))) {
    lastReviewedAt = new Date(raw.lastReviewedAt).toISOString();
  } else if (raw.last_reviewed && raw.last_reviewed !== "Never" && !Number.isNaN(Date.parse(raw.last_reviewed))) {
    lastReviewedAt = new Date(raw.last_reviewed).toISOString();
  }
  const tags = Array.isArray(raw.tags) ? raw.tags.map((t) => String(t).trim()).filter(Boolean) : [];
  return {
    id,
    title: String(raw.title || "Untitled").trim(),
    content: String(raw.content || "").trim(),
    category: String(raw.category || "General").trim() || "General",
    tags,
    difficulty: ["Easy", "Medium", "Hard"].includes(raw.difficulty) ? raw.difficulty : "Medium",
    status: ["New", "Learning", "Mastered"].includes(raw.status) ? raw.status : "New",
    reviewCount: Math.max(0, Number(raw.reviewCount ?? raw.review_count) || 0),
    createdAt: createdDate,
    lastReviewedAt
  };
}

function loadItems() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === null) return createStarterItems();
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error("Saved library data must be a JSON array.");
    return parsed.map(normalizeLegacyItem);
  } catch (error) {
    showToast(`Couldn't load saved notes: ${error.message}`, true);
    return createStarterItems();
  }
}

function saveItems(nextItems, message) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextItems));
    items = nextItems;
    render();
    if (message) showToast(message);
    return true;
  } catch (error) {
    showToast(`Couldn't save notes in this browser: ${error.message}`, true);
    return false;
  }
}

function showToast(message, isError = false) {
  window.clearTimeout(toastTimer);
  toastRegion.innerHTML = `<div class="toast${isError ? " error" : ""}" role="status">${escapeHtml(message)}</div>`;
  toastTimer = window.setTimeout(() => { toastRegion.innerHTML = ""; }, 3400);
}

function localDateKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function loadReviewDays() {
  try {
    const raw = localStorage.getItem(STREAK_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((d) => typeof d === "string") : [];
  } catch {
    return [];
  }
}

function recordReviewDay() {
  const days = new Set(loadReviewDays());
  days.add(localDateKey());
  try {
    localStorage.setItem(STREAK_KEY, JSON.stringify([...days].sort()));
  } catch {
    // Ignore storage quota issues for streak metadata
  }
}

function calculateStreak() {
  const daysSet = new Set(loadReviewDays());
  if (!daysSet.size) return 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  if (!daysSet.has(localDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!daysSet.has(localDateKey(cursor))) return 0;
  }
  let streak = 0;
  while (daysSet.has(localDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function loadQuizScores() {
  try {
    const raw = localStorage.getItem(QUIZ_SCORES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveQuizScore(entry) {
  const scores = loadQuizScores();
  scores.push(entry);
  try {
    localStorage.setItem(QUIZ_SCORES_KEY, JSON.stringify(scores));
  } catch {
    // Ignore storage errors
  }
}

function loadCustomQuizzes() {
  try {
    const raw = localStorage.getItem(CUSTOM_QUIZZES_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function saveCustomQuizzes(map) {
  try {
    localStorage.setItem(CUSTOM_QUIZZES_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

function formatDisplayDate(isoValue) {
  if (!isoValue) return "Never";
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return "Unknown";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(parsed);
}

function daysSinceReview(isoValue) {
  if (!isoValue) return null;
  const reviewedAt = new Date(isoValue);
  if (Number.isNaN(reviewedAt.getTime())) return null;
  return Math.floor((Date.now() - reviewedAt.getTime()) / 86400000);
}

function dueItems(source = items) {
  const now = Date.now();
  return source.flatMap((item) => {
    if (item.nextReviewAt) {
      const nextMs = Date.parse(item.nextReviewAt);
      if (!Number.isNaN(nextMs)) {
        if (now >= nextMs) {
          return [{ ...item, due_reason: "Scheduled review · ready now" }];
        }
        return [];
      }
    }
    const status = item.status || "New";
    if (status === "New") {
      return [{ ...item, due_reason: "New concept · review immediately" }];
    }
    const days = daysSinceReview(item.lastReviewedAt);
    if (days === null) {
      return [{ ...item, due_reason: "Never reviewed · ready for review" }];
    }
    if (status === "Learning" && days >= 3) {
      return [{ ...item, due_reason: `Learning · ${days} days since review (3-day interval)` }];
    }
    if (status === "Mastered" && days >= 7) {
      return [{ ...item, due_reason: `Mastered · ${days} days since review (7-day interval)` }];
    }
    return [];
  });
}

function recordConfidenceReview(itemId, confidence) {
  const target = items.find((i) => String(i.id) === String(itemId));
  if (!target) return;
  const currentReviews = (Number(target.reviewCount) || 0) + 1;
  let days = 3;
  let nextStatus = target.status || "Learning";
  if (confidence === "hard") {
    days = 1;
    nextStatus = "Learning";
  } else if (confidence === "good") {
    days = currentReviews >= 2 && target.status === "Learning" ? 7 : 3;
    nextStatus = currentReviews >= 2 && target.status === "Learning" ? "Mastered" : "Learning";
  } else if (confidence === "easy") {
    days = target.status === "Mastered" ? 14 : 7;
    nextStatus = "Mastered";
  }
  const nextReviewAt = new Date(Date.now() + days * 86400000).toISOString();
  const updated = items.map((i) =>
    String(i.id) === String(itemId)
      ? { ...i, status: nextStatus, reviewCount: currentReviews, lastReviewedAt: new Date().toISOString(), nextReviewAt }
      : i
  );
  recordReviewDay();
  revealedRecallIds.delete(target.id);
  saveItems(updated, `Scheduled next review in ${days} day${days === 1 ? "" : "s"} (${nextStatus}).`);
}

function statistics() {
  const statusCounts = { New: 0, Learning: 0, Mastered: 0 };
  const difficultyCounts = { Easy: 0, Medium: 0, Hard: 0 };
  const categories = {};
  let totalReviews = 0;
  for (const item of items) {
    const status = item.status || "New";
    const difficulty = item.difficulty || "Medium";
    const category = item.category || "General";
    statusCounts[status] = (statusCounts[status] || 0) + 1;
    difficultyCounts[difficulty] = (difficultyCounts[difficulty] || 0) + 1;
    categories[category] = (categories[category] || 0) + 1;
    totalReviews += Number(item.reviewCount) || 0;
  }
  const total = items.length;
  const quizScores = loadQuizScores();
  const quizCount = quizScores.length;
  const quizAccuracy = quizCount
    ? Math.round(quizScores.reduce((sum, q) => sum + (Number(q.accuracy) || 0), 0) / quizCount)
    : null;
  return {
    total,
    statusCounts,
    difficultyCounts,
    categories,
    totalReviews,
    dueCount: dueItems().length,
    masteryRate: total ? Math.round((statusCounts.Mastered / total) * 100) : 0,
    streak: calculateStreak(),
    quizCount,
    quizAccuracy
  };
}

function statusClass(status) {
  return `status-${String(status || "New").toLowerCase()}`;
}

function difficultyClass(difficulty) {
  return `difficulty-${String(difficulty || "Medium").toLowerCase()}`;
}

function relativeDate(value) {
  if (!value) return "Not reviewed yet";
  return `Reviewed ${formatDisplayDate(value)}`;
}

function renderTags(tags) {
  if (!Array.isArray(tags) || !tags.length) return "";
  return `<div class="tag-row">${tags.slice(0, 4).map((t) => `<span class="tag-chip">#${escapeHtml(t)}</span>`).join("")}</div>`;
}

function noteCard(item, showReason = false) {
  const id = escapeHtml(item.id);
  const isReviewQueue = showReason;
  const isRevealed = !isReviewQueue || revealedRecallIds.has(item.id);

  if (isReviewQueue) {
    return `
      <article class="flip-card${isRevealed ? " is-flipped" : ""}" data-card-id="${id}">
        <div class="flip-card-inner">
          <div class="flip-face flip-front">
            <div class="note-card-top">
              <span class="category-label">${escapeHtml(item.category || "General")}</span>
              <span class="status-pill ${statusClass(item.status)}">${escapeHtml(item.status || "New")}</span>
            </div>
            <h3 style="margin:0.875rem 0 0.5rem;font-size:1.25rem;font-weight:500">${escapeHtml(item.title || "Untitled")}</h3>
            ${renderTags(item.tags)}
            <div class="flip-prompt-hint">Recall the explanation from memory, then flip to check.</div>
            ${showReason ? `<div class="review-reason">${escapeHtml(item.due_reason)}</div>` : ""}
            <div class="card-actions" style="margin-top:auto">
              <button class="button button-primary button-small" type="button" data-action="reveal-recall" data-id="${id}">Flip Card <span class="kbd-hint">Space</span></button>
              <button class="card-action" data-action="view" data-id="${id}">Open</button>
            </div>
          </div>
          <div class="flip-face flip-back">
            <div class="note-card-top">
              <span class="category-label">${escapeHtml(item.title || "Untitled")}</span>
              <button class="button-text" type="button" data-action="hide-recall" data-id="${id}">Flip back</button>
            </div>
            <div class="note-content formatted-note" style="margin:0.75rem 0;-webkit-line-clamp:5">${formatNoteContent(item.content || "")}</div>
            <div class="confidence-row" style="margin-top:auto">
              <button class="conf-btn conf-hard" type="button" data-confidence="hard" data-id="${id}">Hard · 1d</button>
              <button class="conf-btn conf-good" type="button" data-confidence="good" data-id="${id}">Good · 3d</button>
              <button class="conf-btn conf-easy" type="button" data-confidence="easy" data-id="${id}">Easy · 7d</button>
            </div>
            <div class="card-actions">
              <button class="card-action" data-action="quiz-note" data-id="${id}">⚡ Quiz</button>
              <button class="card-action" data-action="edit" data-id="${id}">Edit</button>
            </div>
          </div>
        </div>
      </article>`;
  }

  return `
    <article class="note-card" data-card-id="${id}">
      <div class="note-card-top">
        <span class="category-label">${escapeHtml(item.category || "General")}</span>
        <span class="status-pill ${statusClass(item.status)}">${escapeHtml(item.status || "New")}</span>
      </div>
      <h3>${escapeHtml(item.title || "Untitled")}</h3>
      ${renderTags(item.tags)}
      <div class="note-content formatted-note">${formatNoteContent(item.content || "")}</div>
      <div class="note-card-bottom">
        <div class="note-card-tags">
          <span class="difficulty-pill ${difficultyClass(item.difficulty)}">${escapeHtml(item.difficulty || "Medium")}</span>
          <span class="note-date">${Number(item.reviewCount) || 0} review${Number(item.reviewCount) === 1 ? "" : "s"}</span>
        </div>
        <button class="button-text" data-action="view" data-id="${id}" aria-label="View ${escapeHtml(item.title)}">Open&nbsp;↗</button>
      </div>
      <div class="card-actions">
        <button class="card-action review-action" data-action="review" data-id="${id}">✓ Review</button>
        <button class="card-action" data-action="quiz-note" data-id="${id}">⚡ Quiz</button>
        <button class="card-action" data-action="edit" data-id="${id}">Edit</button>
        <button class="card-action" data-action="delete" data-id="${id}">Delete</button>
      </div>
    </article>`;
}

function pageHeading(eyebrow, title, description, right = "") {
  return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${description}</p></div>${right}</div>`;
}

function dashboardMarkup() {
  const stats = statistics();
  return `
    <section class="welcome-panel">
      <div class="welcome-copy">
        <div class="eyebrow">YOUR KNOWLEDGE, IN GOOD HANDS</div>
        <h1>A little review goes a long way.</h1>
        <p>Keep the ideas you learn close. Practice active recall, track your daily streak, and test yourself with quick quizzes.</p>
        <div class="welcome-actions">
          <button class="button button-primary" data-action="add"><span class="plus">+</span> Capture a thought</button>
          <button class="button button-quiet" data-page="review">See what needs a review&nbsp; →</button>
        </div>
      </div>
      <div class="welcome-streak" aria-label="Daily review streak">
        <span class="streak-flame">🔥</span>
        <strong>${stats.streak} day${stats.streak === 1 ? "" : "s"}</strong>
        <small>Review streak</small>
      </div>
    </section>`;
}

function libraryMarkup() {
  const categories = [...new Set(items.map((item) => item.category || "General"))].sort((a, b) => a.localeCompare(b));
  return `
    ${pageHeading("YOUR KNOWLEDGE BASE", "My library", "All your saved concepts, ready whenever you need them.", `
      <div class="heading-actions">
        <button class="button button-primary" data-action="smart-analyze">✦ Smart Analyze</button>
        <button class="button button-quiet" data-action="topic-quiz">⚡ Topic quiz</button>
        <button class="button button-quiet" data-action="export-json">↓ Export library</button>
      </div>`)}
    <div class="toolbar">
      <label class="search-box"><input class="search-input" id="library-search" type="search" placeholder="Search concepts, notes, tags, categories..." aria-label="Search library"></label>
      <select class="select-input" id="category-filter" aria-label="Filter by category"><option value="all">All categories</option>${categories.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join("")}</select>
      <select class="select-input" id="difficulty-filter" aria-label="Filter by difficulty"><option value="all">Any difficulty</option><option>Easy</option><option>Medium</option><option>Hard</option></select>
      <select class="select-input" id="status-filter" aria-label="Filter by status"><option value="all">Any status</option><option>New</option><option>Learning</option><option>Mastered</option></select>
      <span class="results-label" id="results-label">${items.length} concept${items.length === 1 ? "" : "s"}</span>
    </div>
    <div class="dropzone-banner" id="library-dropzone">
      Drop <strong>.md</strong> or <strong>.txt</strong> files here to import them directly into your library
    </div>
    <div class="library-grid" id="library-grid">${items.length ? items.map((item) => noteCard(item)).join("") : `<div class="panel empty-state" style="grid-column:1/-1">No notes yet. Add your first concept to get started.</div>`}</div>`;
}

function reviewMarkup() {
  const due = dueItems();
  return `
    ${pageHeading("ACTIVE RECALL & SPACED PRACTICE", "Review queue", "Recall the explanation before revealing. Press Space to reveal the next card.", `<span class="status-pill ${due.length ? "status-new" : "status-mastered"}">${due.length} due today</span>`)}
    ${due.length ? `<div class="review-grid">${due.map((item) => noteCard(item, true)).join("")}</div>` : `<section class="panel empty-state" style="padding:52px 20px"><div style="font-size:28px;margin-bottom:9px;color:#75a581">✓</div><strong style="color:#53635a">You're all caught up.</strong><div style="margin-top:6px">Add something new or come back when it's time for another review.</div></section>`}`;
}

function chartRow(label, count, total, fillClass = "") {
  const pct = total ? Math.round((count / total) * 100) : 0;
  return `
    <div class="chart-row">
      <span>${escapeHtml(label)}</span>
      <div class="chart-track" role="progressbar" aria-label="${escapeHtml(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
        <div class="chart-fill ${fillClass}" style="width:${pct}%"></div>
      </div>
      <span class="chart-count">${count} (${pct}%)</span>
    </div>`;
}

function analyticsMarkup() {
  const stats = statistics();
  const categories = Object.entries(stats.categories).sort((a, b) => b[1] - a[1]);
  const quizScores = loadQuizScores().slice(-5).reverse();
  return `
    ${pageHeading("YOUR LEARNING, AT A GLANCE", "Insights", "A simple picture of what you're learning, your retention streak, and quiz accuracy.", `<div class="heading-actions"><button class="button button-primary" data-action="smart-analyze">✦ Smart Analyze</button><button class="button button-quiet" data-action="export-report">↓ Export report</button></div>`)}
    <div class="metric-grid">
      <article class="metric-card"><div class="metric-top"><span>Total concepts</span><span class="metric-icon">▤</span></div><div class="metric-value">${stats.total}</div><div class="metric-foot">Across ${Object.keys(stats.categories).length} categor${Object.keys(stats.categories).length === 1 ? "y" : "ies"}</div></article>
      <article class="metric-card"><div class="metric-top"><span>Review streak</span><span class="metric-icon">🔥</span></div><div class="metric-value">${stats.streak}<span style="font-size:14px">d</span></div><div class="metric-foot">${stats.totalReviews} total review sessions</div></article>
      <article class="metric-card"><div class="metric-top"><span>Mastery rate</span><span class="metric-icon">↗</span></div><div class="metric-value">${stats.masteryRate}%</div><div class="metric-foot">Concepts marked as mastered</div></article>
      <article class="metric-card"><div class="metric-top"><span>Quiz accuracy</span><span class="metric-icon">⚡</span></div><div class="metric-value">${stats.quizAccuracy !== null ? `${stats.quizAccuracy}%` : "—"}</div><div class="metric-foot">${stats.quizCount} quiz${stats.quizCount === 1 ? "" : "zes"} completed</div></article>
    </div>
    <div class="analytics-grid">
      <section class="analytics-panel"><h2>Learning status</h2><p>How far along your concepts are</p>
        ${chartRow("Mastered", stats.statusCounts.Mastered, stats.total, "")}
        ${chartRow("Learning", stats.statusCounts.Learning, stats.total, "status-learning-fill")}
        ${chartRow("New", stats.statusCounts.New, stats.total, "status-new-fill")}
        <div style="border-top:1px solid #f0f2ef;margin-top:18px;padding-top:12px">
          <h2 style="margin-bottom:4px">Quiz performance</h2>
          <p style="color:#99a19c;font-size:10px;margin:0 0 10px">Recent quiz accuracy across notes & topics</p>
          ${stats.quizAccuracy !== null ? `
            <div class="chart-row">
              <span>Accuracy</span>
              <div class="chart-track" role="progressbar" aria-label="Quiz accuracy" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${stats.quizAccuracy}">
                <div class="chart-fill" style="width:${stats.quizAccuracy}%"></div>
              </div>
              <span class="chart-count">${stats.quizAccuracy}%</span>
            </div>
            <div class="quiz-history-list">
              ${quizScores.map((q) => `<div class="category-row"><span>${escapeHtml(q.title || q.category)}</span><span class="category-count">${q.score}/${q.total} (${q.accuracy}%)</span></div>`).join("")}
            </div>
          ` : `<div class="empty-state">Complete a post-reading or topic quiz to see accuracy here.</div>`}
        </div>
      </section>
      <section class="analytics-panel"><h2>Difficulty & categories</h2><p>Where your attention is going</p>
        ${chartRow("Easy", stats.difficultyCounts.Easy, stats.total, "")}
        ${chartRow("Medium", stats.difficultyCounts.Medium, stats.total, "diff-medium-fill")}
        ${chartRow("Hard", stats.difficultyCounts.Hard, stats.total, "diff-hard-fill")}
        <div style="border-top:1px solid #f0f2ef;margin-top:18px;padding-top:12px">
          <div class="eyebrow" style="margin-bottom:5px">TOP CATEGORIES</div>
          ${categories.length ? categories.slice(0, 6).map(([category, count]) => `<div class="category-row"><span>${escapeHtml(category)}</span><span class="category-count">${count} concept${count === 1 ? "" : "s"}</span></div>`).join("") : `<div class="empty-state">No categories yet.</div>`}
        </div>
      </section>
    </div>
    <section class="analytics-panel heatmap-panel">
      <h2>30-day review activity</h2>
      <p>Days you completed at least one active recall review</p>
      <div class="heatmap-grid">
        ${(() => {
          const daysSet = new Set(loadReviewDays());
          const cells = [];
          for (let i = 29; i >= 0; i--) {
            const d = new Date(Date.now() - i * 86400000);
            const key = d.toISOString().slice(0, 10);
            const active = daysSet.has(key);
            const isToday = i === 0;
            cells.push(`<div class="heatmap-cell${active ? " is-active" : ""}${isToday ? " is-today" : ""}" title="${escapeHtml(key)}${active ? " · Reviewed" : " · No review"}"></div>`);
          }
          return cells.join("");
        })()}
      </div>
    </section>`;
}

function render() {
  document.querySelectorAll("[data-page]").forEach((button) => {
    if (button.classList.contains("nav-link")) button.classList.toggle("active", button.dataset.page === currentPage);
  });
  document.querySelector("#page-crumb").textContent = ({
    dashboard: "Overview",
    library: "My library",
    review: "Review queue",
    analytics: "Insights"
  })[currentPage];
  document.querySelector("#library-count").textContent = String(items.length);
  document.querySelector("#queue-count").textContent = String(dueItems().length);
  const heroTotal = document.querySelector("#hero-total-count");
  if (heroTotal) heroTotal.textContent = String(items.length);
  const heroCardEl = document.querySelector(".hero-card");
  if (heroCardEl) heroCardEl.classList.toggle("is-compact", currentPage !== "dashboard");
  pageContent.innerHTML = ({
    dashboard: dashboardMarkup,
    library: libraryMarkup,
    review: reviewMarkup,
    analytics: analyticsMarkup
  })[currentPage]();
  if (currentPage === "library") bindLibraryFilters();
  if (typeof window.__animateWorkspace === "function") window.__animateWorkspace();
}

function navigate(page) {
  if (!["dashboard", "library", "review", "analytics"].includes(page)) return;
  currentPage = page;
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function bindLibraryFilters() {
  const search = document.querySelector("#library-search");
  const categoryFilter = document.querySelector("#category-filter");
  const difficultyFilter = document.querySelector("#difficulty-filter");
  const statusFilter = document.querySelector("#status-filter");
  const update = () => {
    const query = search.value.trim().toLocaleLowerCase();
    const visible = items.filter((item) => {
      const tagsText = Array.isArray(item.tags) ? item.tags.join(" ") : "";
      const matchesQuery = [item.title, item.content, item.category, tagsText].some((value) => String(value || "").toLocaleLowerCase().includes(query));
      const matchesCategory = categoryFilter.value === "all" || item.category === categoryFilter.value;
      const matchesDifficulty = difficultyFilter.value === "all" || item.difficulty === difficultyFilter.value;
      const matchesStatus = statusFilter.value === "all" || item.status === statusFilter.value;
      return matchesQuery && matchesCategory && matchesDifficulty && matchesStatus;
    });
    document.querySelector("#library-grid").innerHTML = visible.length
      ? visible.map((item) => noteCard(item)).join("")
      : `<div class="panel empty-state" style="grid-column:1/-1">No concepts match those filters.</div>`;
    document.querySelector("#results-label").textContent = `${visible.length} concept${visible.length === 1 ? "" : "s"}`;
    if (typeof window.__animateWorkspace === "function") window.__animateWorkspace(document.querySelector("#library-grid"));
  };
  [search, categoryFilter, difficultyFilter, statusFilter].forEach((element) => {
    element.addEventListener(element === search ? "input" : "change", update);
  });

  const dropzone = document.querySelector("#library-dropzone");
  if (dropzone) {
    ["dragenter", "dragover"].forEach((ev) => {
      dropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropzone.classList.add("is-dragover");
      });
    });
    ["dragleave", "drop"].forEach((ev) => {
      dropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropzone.classList.remove("is-dragover");
      });
    });
    dropzone.addEventListener("drop", async (e) => {
      const files = [...(e.dataTransfer?.files || [])].filter((f) => /\.(md|txt)$/i.test(f.name));
      if (!files.length) {
        showToast("Please drop .md or .txt files.", true);
        return;
      }
      const imported = [];
      for (const f of files) {
        const raw = (await f.text()).trim();
        if (!raw) continue;
        const lines = raw.split(/\r?\n/);
        const firstHeading = lines[0]?.match(/^#\s+(.+)$/);
        const title = firstHeading ? firstHeading[1].trim() : f.name.replace(/\.(md|txt)$/i, "");
        const content = firstHeading ? lines.slice(1).join("\n").trim() : raw;
        imported.push({
          id: generateId(),
          title,
          content: content || title,
          category: "Imported",
          tags: ["markdown"],
          difficulty: "Medium",
          status: "New",
          reviewCount: 0,
          createdAt: new Date().toISOString(),
          lastReviewedAt: null
        });
      }
      if (imported.length) {
        saveItems([...items, ...imported], `Imported ${imported.length} note${imported.length === 1 ? "" : "s"} from file.`);
      }
    });
  }
}

function modalFrame(title, subtitle, body, wide = false) {
  if (typeof window.__lockScroll === "function") window.__lockScroll();
  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-action="backdrop-close">
      <section class="modal${wide ? " modal-wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-head"><div><h2 id="modal-title">${title}</h2><p>${subtitle}</p></div><button class="modal-close" data-action="close-modal" aria-label="Close dialog">×</button></div>
        ${body}
      </section>
    </div>`;
  modalRoot.querySelector(".modal-close").focus();
}

function closeModal() {
  modalRoot.innerHTML = "";
  if (typeof window.__unlockScroll === "function") window.__unlockScroll();
}

function openItemForm(item = null) {
  const editing = item !== null;
  const title = editing ? "Edit this concept" : "Capture a new concept";
  const subtitle = editing ? "Update your note and its learning details." : "Save an idea you want to remember.";
  const existingTags = Array.isArray(item?.tags) ? item.tags.join(", ") : "";
  modalFrame(title, subtitle, `
    <form id="item-form">
      <div class="form-grid">
        <div class="form-field full"><label for="item-title">Concept title</label><input class="form-control" id="item-title" name="title" maxlength="120" required value="${escapeHtml(item?.title || "")}" placeholder="e.g. The water cycle"></div>
        <div class="form-field full"><label for="item-content">Notes / definition</label><textarea class="form-control" id="item-content" name="content" maxlength="5000" required placeholder="Supports line breaks, \`inline code\`, and \`\`\`code blocks\`\`\`...">${escapeHtml(item?.content || "")}</textarea><span class="form-hint">Supports line breaks, \`inline code\`, and fenced \`\`\`code blocks\`\`\`.</span></div>
        <div class="form-field"><label for="item-category">Category</label><input class="form-control" id="item-category" name="category" maxlength="50" required value="${escapeHtml(item?.category || "")}" placeholder="e.g. Science"></div>
        <div class="form-field"><label for="item-difficulty">Difficulty</label><select class="form-control" id="item-difficulty" name="difficulty"><option${(item?.difficulty || "Medium") === "Easy" ? " selected" : ""}>Easy</option><option${(item?.difficulty || "Medium") === "Medium" ? " selected" : ""}>Medium</option><option${(item?.difficulty || "Medium") === "Hard" ? " selected" : ""}>Hard</option></select></div>
        <div class="form-field full"><label for="item-tags">Tags (optional, comma-separated)</label><input class="form-control" id="item-tags" name="tags" maxlength="120" value="${escapeHtml(existingTags)}" placeholder="e.g. loops, fundamentals, exam"></div>
        ${editing ? `<div class="form-field"><label for="item-status">Learning status</label><select class="form-control" id="item-status" name="status"><option${item.status === "New" ? " selected" : ""}>New</option><option${item.status === "Learning" ? " selected" : ""}>Learning</option><option${item.status === "Mastered" ? " selected" : ""}>Mastered</option></select></div>` : ""}
      </div>
      <div class="modal-actions"><span></span><div class="modal-actions-right"><button class="button button-quiet" type="button" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">${editing ? "Save changes" : "Save concept"}</button></div></div>
    </form>`, true);
  document.querySelector("#item-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const titleValue = String(formData.get("title") || "").trim();
    const contentValue = String(formData.get("content") || "").trim();
    const categoryRaw = String(formData.get("category") || "").trim() || "General";
    if (!titleValue || !contentValue) {
      showToast("Add both a title and some notes before saving.", true);
      return;
    }
    const tags = String(formData.get("tags") || "").split(",").map((t) => t.trim()).filter(Boolean);
    const difficulty = String(formData.get("difficulty") || "Medium");
    const category = categoryRaw[0].toLocaleUpperCase() + categoryRaw.slice(1);
    let updatedItems;
    if (editing) {
      updatedItems = items.map((candidate) => candidate.id === item.id ? {
        ...candidate,
        title: titleValue,
        content: contentValue,
        category,
        tags,
        difficulty,
        status: String(formData.get("status") || item.status)
      } : candidate);
    } else {
      updatedItems = [...items, {
        id: generateId(),
        title: titleValue,
        content: contentValue,
        category,
        tags,
        difficulty,
        status: "New",
        reviewCount: 0,
        createdAt: new Date().toISOString(),
        lastReviewedAt: null
      }];
    }
    const saved = saveItems(updatedItems, editing ? "Your changes are saved." : "Concept added to your library.");
    if (saved) closeModal();
  });
}

function findRelatedItems(item) {
  const text = String(item.content || "");
  const wikiTitles = new Set([...text.matchAll(/\[\[([^\]\n]+)\]\]/g)].map((m) => m[1].trim().toLowerCase()));
  const itemTags = new Set((item.tags || []).map((t) => String(t).toLowerCase()));
  return items
    .filter((other) => other.id !== item.id)
    .map((other) => {
      let score = 0;
      if (wikiTitles.has(String(other.title || "").trim().toLowerCase())) score += 5;
      if (other.category && other.category === item.category) score += 2;
      for (const t of other.tags || []) {
        if (itemTags.has(String(t).toLowerCase())) score += 2;
      }
      return { other, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((entry) => entry.other);
}

function openDetail(item) {
  const id = escapeHtml(item.id);
  const related = findRelatedItems(item);
  modalFrame(escapeHtml(item.title || "Untitled"), escapeHtml(item.category || "General"), `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap">
      ${renderTags(item.tags)}
      <button class="button button-quiet button-small" type="button" id="toggle-cloze-btn">Hide Code / Cloze</button>
    </div>
    <div class="detail-content formatted-note" id="detail-content-box">${formatNoteContent(item.content || "")}</div>
    <div class="detail-meta"><span><strong>Difficulty</strong> · ${escapeHtml(item.difficulty || "Medium")}</span><span><strong>Status</strong> · ${escapeHtml(item.status || "New")}</span><span><strong>Reviews</strong> · ${Number(item.reviewCount) || 0}</span><span><strong>Added</strong> · ${escapeHtml(formatDisplayDate(item.createdAt))}</span><span>${escapeHtml(relativeDate(item.lastReviewedAt))}</span></div>
    ${related.length ? `
      <div class="related-notes-box">
        <div class="eyebrow">RELATED CONCEPTS</div>
        <div class="related-chips">
          ${related.map((r) => `<button type="button" class="card-action" data-action="view" data-id="${escapeHtml(r.id)}">${escapeHtml(r.title)}</button>`).join("")}
        </div>
      </div>` : ""}
    <div class="detail-actions">
      <button class="button button-primary button-small" data-action="review" data-id="${id}">✓ Mark reviewed</button>
      <button class="button button-quiet button-small" data-action="quiz-note" data-id="${id}">⚡ Quiz this note</button>
      <button class="button button-quiet button-small" data-action="custom-quiz" data-id="${id}">⚙ Custom quiz</button>
      <button class="button button-quiet button-small" data-action="edit" data-id="${id}">Edit note</button>
    </div>`, true);

  const toggleClozeBtn = document.querySelector("#toggle-cloze-btn");
  const contentBox = document.querySelector("#detail-content-box");
  if (toggleClozeBtn && contentBox) {
    toggleClozeBtn.addEventListener("click", () => {
      const masked = contentBox.classList.toggle("is-cloze-masked");
      toggleClozeBtn.textContent = masked ? "Show Code / Cloze" : "Hide Code / Cloze";
    });
  }
}

function openReview(item) {
  const id = escapeHtml(item.id);
  let revealed = revealedRecallIds.has(item.id);
  const renderReviewBody = () => {
    modalFrame("Active recall review", `Take a moment with “${escapeHtml(item.title)}”.`, `
      <div class="detail-meta" style="margin-bottom:10px">
        <span><strong>Category</strong> · ${escapeHtml(item.category)}</span>
        <span><strong>Difficulty</strong> · ${escapeHtml(item.difficulty)}</span>
        <span><strong>Status</strong> · ${escapeHtml(item.status)}</span>
      </div>
      ${revealed
        ? `<div class="detail-content formatted-note">${formatNoteContent(item.content || "")}</div>
           <form id="review-form">
             <div class="form-field"><label for="review-status">Update learning status</label><select class="form-control" id="review-status" name="status"><option value="keep">Keep / auto-advance (${escapeHtml(item.status || "New")})</option><option value="New">New</option><option value="Learning">Learning</option><option value="Mastered">Mastered</option></select></div>
             <div class="modal-actions"><span></span><div class="modal-actions-right"><button class="button button-quiet" type="button" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Save review</button></div></div>
           </form>`
        : `<div class="recall-mask modal-recall-mask">
             <p>Recall the explanation in your head before revealing the answer.</p>
             <button class="button button-primary" type="button" id="modal-reveal-btn">Reveal Answer <span class="kbd-hint">Space</span></button>
           </div>
           <div class="modal-actions"><span></span><div class="modal-actions-right"><button class="button button-quiet" type="button" data-action="close-modal">Cancel</button></div></div>`
      }`, true);

    const revealBtn = document.querySelector("#modal-reveal-btn");
    if (revealBtn) {
      revealBtn.addEventListener("click", () => {
        revealed = true;
        revealedRecallIds.add(item.id);
        renderReviewBody();
      });
    }
    const form = document.querySelector("#review-form");
    if (form) {
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const selectedStatus = new FormData(event.currentTarget).get("status");
        const nowIso = new Date().toISOString();
        const nextItems = items.map((candidate) => {
          if (candidate.id !== item.id) return candidate;
          let nextStatus = selectedStatus === "keep" ? candidate.status : selectedStatus;
          const reviewCount = (Number(candidate.reviewCount) || 0) + 1;
          if (selectedStatus === "keep" && nextStatus === "New") nextStatus = "Learning";
          else if (selectedStatus === "keep" && nextStatus === "Learning" && reviewCount >= 4) nextStatus = "Mastered";
          return { ...candidate, reviewCount, lastReviewedAt: nowIso, status: nextStatus };
        });
        revealedRecallIds.delete(item.id);
        recordReviewDay();
        if (saveItems(nextItems, "Review logged. Streak updated!")) {
          const updated = items.find((c) => c.id === item.id) || item;
          modalFrame("Review logged!", `Great job revisiting “${escapeHtml(updated.title)}”.`, `
            <div class="insight-highlight" style="margin-top:0">Would you like to reinforce this with a quick 3–5 question quiz?</div>
            <div class="modal-actions">
              <span></span>
              <div class="modal-actions-right">
                <button class="button button-quiet" type="button" data-action="close-modal">Done</button>
                <button class="button button-quiet" type="button" data-action="quiz-category" data-category="${escapeHtml(updated.category)}">Quiz ${escapeHtml(updated.category)}</button>
                <button class="button button-primary" type="button" data-action="quiz-note" data-id="${id}">⚡ Quiz this note</button>
              </div>
            </div>`);
        }
      });
    }
  };
  renderReviewBody();
}

function confirmDelete(item) {
  modalFrame("Delete this concept?", "This removes the note from your library.", `
    <div class="detail-content"><strong>${escapeHtml(item.title)}</strong><br>${formatNoteContent(item.content || "")}</div>
    <div class="modal-actions"><span></span><div class="modal-actions-right"><button class="button button-quiet" data-action="close-modal">Keep it</button><button class="button button-danger" data-action="confirm-delete" data-id="${escapeHtml(item.id)}">Delete note</button></div></div>`);
}

function confirmResetDemo() {
  modalFrame("Reset to Demo Data?", "This will replace your current library with the starter demo concepts.", `
    <div class="insight-highlight" style="margin-top:0">Your existing notes will be overwritten. Export your library first if you want to keep a backup.</div>
    <div class="modal-actions">
      <span></span>
      <div class="modal-actions-right">
        <button class="button button-quiet" type="button" data-action="close-modal">Cancel</button>
        <button class="button button-danger" type="button" data-action="confirm-reset-demo">Reset to Demo Data</button>
      </div>
    </div>`);
}

// ============================================================================
// CLIENT-SIDE QUIZ ENGINE (No external libraries or APIs)
// ============================================================================
const STOPWORDS = new Set([
  "about", "above", "after", "again", "against", "because", "before", "below", "between",
  "could", "does", "doing", "during", "each", "from", "have", "having", "into", "more",
  "most", "other", "should", "since", "some", "such", "than", "that", "their", "them",
  "then", "there", "these", "they", "this", "those", "through", "under", "until", "very",
  "what", "when", "where", "which", "while", "with", "would", "your", "when"
]);

function stripCodeForQuiz(text) {
  return String(text || "").replace(/```[\s\S]*?```/g, " ").replace(/`/g, "");
}

function generateAutoQuestionsForConcept(concept, pool = items) {
  const questions = [];
  const plain = stripCodeForQuiz(concept.content).trim();
  const words = plain.match(/\b[A-Za-z][A-Za-z0-9_-]{3,}\b/g) || [];
  const candidates = [...new Set(words.filter((w) => !STOPWORDS.has(w.toLowerCase())))];

  // 1. Fill-in-the-blank from note content
  if (candidates.length > 0) {
    const answer = candidates[Math.floor(candidates.length / 2)];
    const blanked = plain.replace(new RegExp(`\\b${answer}\\b`), "______");
    questions.push({
      type: "fill",
      conceptId: concept.id,
      prompt: `Fill in the blank for “${concept.title}”: ${blanked.slice(0, 220)}`,
      answer
    });
  }

  // 1b. Auto-generated 4-option MCQ
  const otherTitles = pool.filter((i) => i.id !== concept.id && i.title).map((i) => i.title);
  if (otherTitles.length >= 2 && plain.length > 15) {
    const distractors = [...otherTitles].sort(() => Math.random() - 0.5).slice(0, 3);
    const options = [concept.title, ...distractors].sort(() => Math.random() - 0.5);
    questions.push({
      type: "mcq",
      conceptId: concept.id,
      prompt: `Which concept matches this description? “${plain.slice(0, 140)}${plain.length > 140 ? "…" : ""}”`,
      options,
      answer: concept.title
    });
  }

  // 2. True / False check
  const otherCats = [...new Set(pool.map((i) => i.category).filter((c) => c && c !== concept.category))];
  const makeFalse = otherCats.length > 0 && Math.random() > 0.5;
  if (makeFalse) {
    const wrongCat = otherCats[0];
    questions.push({
      type: "tf",
      conceptId: concept.id,
      prompt: `True or False: “${concept.title}” is categorized under ${wrongCat}.`,
      answer: "False",
      explanation: `It is categorized under ${concept.category}.`
    });
  } else {
    questions.push({
      type: "tf",
      conceptId: concept.id,
      prompt: `True or False: “${concept.title}” belongs to ${concept.category} (${concept.difficulty} difficulty).`,
      answer: "True",
      explanation: `${concept.title} is in ${concept.category} with ${concept.difficulty} difficulty.`
    });
  }

  // 3. Self-explanation prompt with Reveal Key Points toggle
  questions.push({
    type: "explain",
    conceptId: concept.id,
    prompt: `Self-Explanation: Explain “${concept.title}” in your own words, then reveal key points to check yourself.`,
    keyPoints: concept.content
  });

  // 4. Optional second fill-in-the-blank if another keyword exists
  if (candidates.length > 2) {
    const secondAnswer = candidates[0];
    const blanked2 = plain.replace(new RegExp(`\\b${secondAnswer}\\b`), "______");
    questions.push({
      type: "fill",
      conceptId: concept.id,
      prompt: `Complete the key term in “${concept.title}”: ${blanked2.slice(0, 220)}`,
      answer: secondAnswer
    });
  }

  return questions;
}

function buildQuizSet({ concept = null, category = null }) {
  const customMap = loadCustomQuizzes();
  let questions = [];
  if (concept) {
    const custom = Array.isArray(customMap[concept.id]) ? customMap[concept.id] : [];
    questions = [...custom.map((q) => ({ ...q, conceptId: concept.id }))];
    if (questions.length < 3) {
      const auto = generateAutoQuestionsForConcept(concept, items);
      for (const q of auto) {
        if (questions.length >= 4) break;
        questions.push(q);
      }
    }
    return questions.slice(0, 5);
  }

  const pool = category && category !== "all" ? items.filter((i) => i.category === category) : items;
  for (const c of pool) {
    const custom = Array.isArray(customMap[c.id]) ? customMap[c.id] : [];
    if (custom.length) {
      questions.push({ ...custom[0], conceptId: c.id });
    } else {
      const auto = generateAutoQuestionsForConcept(c, items);
      if (auto.length) questions.push(auto[0]);
    }
    if (questions.length >= 5) break;
  }
  if (questions.length < 3 && pool.length) {
    for (const c of pool) {
      for (const q of generateAutoQuestionsForConcept(c, items)) {
        if (questions.length >= 4) break;
        questions.push(q);
      }
      if (questions.length >= 4) break;
    }
  }
  return questions.slice(0, 5);
}

function startQuiz({ concept = null, category = null }) {
  const questions = buildQuizSet({ concept, category });
  if (!questions.length) {
    showToast("Add at least one note before starting a quiz.", true);
    return;
  }
  const titleLabel = concept ? concept.title : (category && category !== "all" ? `${category} Topic Quiz` : "Library Topic Quiz");
  let index = 0;
  let score = 0;
  let answeredCurrent = false;
  let keyPointsVisible = false;

  const renderQuestion = () => {
    const q = questions[index];
    const progressPct = Math.round(((index + 1) / questions.length) * 100);
    let interactionHtml = "";
    if (q.type === "fill") {
      interactionHtml = `
        <form id="quiz-answer-form" class="quiz-form">
          <input class="form-control" id="quiz-fill-input" type="text" placeholder="Type the missing term..." autocomplete="off" required>
          <button class="button button-primary" type="submit">Check answer</button>
        </form>`;
    } else if (q.type === "mcq") {
      interactionHtml = `
        <div class="mcq-grid">
          ${(q.options || []).map((opt) => `<button class="mcq-option quiz-choice" type="button" data-mcq="${escapeHtml(opt)}">${escapeHtml(opt)}</button>`).join("")}
        </div>`;
    } else if (q.type === "tf") {
      interactionHtml = `
        <div class="quiz-tf-actions">
          <button class="button button-quiet quiz-choice" type="button" data-tf="True">True</button>
          <button class="button button-quiet quiz-choice" type="button" data-tf="False">False</button>
        </div>`;
    } else {
      interactionHtml = `
        <div class="quiz-explain-box">
          <textarea class="form-control" id="quiz-explain-input" placeholder="Jot down your explanation (optional)..."></textarea>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
            <button class="button button-quiet button-small" type="button" id="toggle-keypoints-btn">${keyPointsVisible ? "Hide Key Points" : "Reveal Key Points"}</button>
          </div>
          ${keyPointsVisible ? `<div class="detail-content formatted-note" style="margin-top:10px">${formatNoteContent(q.keyPoints || "")}</div>` : ""}
          <div class="quiz-tf-actions" style="margin-top:10px">
            <button class="button button-primary button-small" type="button" data-self="pass">✓ I got the key points</button>
            <button class="button button-quiet button-small" type="button" data-self="miss">↻ Needs more review</button>
          </div>
        </div>`;
    }

    modalFrame(`Quiz: ${escapeHtml(titleLabel)}`, `Question ${index + 1} of ${questions.length}`, `
      <div class="chart-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progressPct}" style="margin-bottom:14px">
        <div class="chart-fill" style="width:${progressPct}%"></div>
      </div>
      <div class="quiz-prompt">${escapeHtml(q.prompt)}</div>
      ${interactionHtml}
      <div id="quiz-feedback" class="quiz-feedback" aria-live="polite"></div>
      <div class="modal-actions">
        <span class="note-date">Score: ${score}/${questions.length}</span>
        <div class="modal-actions-right">
          <button class="button button-quiet" type="button" data-action="close-modal">Exit quiz</button>
          <button class="button button-primary" type="button" id="quiz-next-btn" style="display:none">${index + 1 < questions.length ? "Next question →" : "Finish quiz"}</button>
        </div>
      </div>`, true);

    const feedbackEl = document.querySelector("#quiz-feedback");
    const nextBtn = document.querySelector("#quiz-next-btn");

    const markAnswered = (isCorrect, detailText) => {
      if (answeredCurrent) return;
      answeredCurrent = true;
      if (isCorrect) score += 1;
      feedbackEl.innerHTML = `<div class="quiz-result ${isCorrect ? "correct" : "wrong"}">${isCorrect ? "✓ Correct!" : "✕ Not quite."} ${escapeHtml(detailText || "")}</div>`;
      nextBtn.style.display = "inline-flex";
    };

    const fillForm = document.querySelector("#quiz-answer-form");
    if (fillForm) {
      fillForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const val = document.querySelector("#quiz-fill-input").value.trim();
        const ok = val.toLowerCase() === String(q.answer || "").trim().toLowerCase();
        markAnswered(ok, ok ? "" : `Expected: ${q.answer}`);
      });
    }

    document.querySelectorAll("[data-tf]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ok = btn.dataset.tf === q.answer;
        markAnswered(ok, q.explanation || `Answer: ${q.answer}`);
      });
    });

    document.querySelectorAll("[data-mcq]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ok = btn.dataset.mcq === q.answer;
        markAnswered(ok, ok ? "" : `Correct concept: ${q.answer}`);
      });
    });

    const toggleKp = document.querySelector("#toggle-keypoints-btn");
    if (toggleKp) {
      toggleKp.addEventListener("click", () => {
        keyPointsVisible = !keyPointsVisible;
        renderQuestion();
      });
    }

    document.querySelectorAll("[data-self]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ok = btn.dataset.self === "pass";
        markAnswered(ok, ok ? "Logged as understood." : "Marked for further review.");
      });
    });

    nextBtn.addEventListener("click", () => {
      index += 1;
      answeredCurrent = false;
      keyPointsVisible = false;
      if (index < questions.length) {
        renderQuestion();
      } else {
        finishQuiz();
      }
    });
  };

  const finishQuiz = () => {
    const accuracy = Math.round((score / questions.length) * 100);
    saveQuizScore({
      id: generateId(),
      conceptId: concept ? concept.id : null,
      category: concept ? concept.category : (category || "All"),
      title: titleLabel,
      score,
      total: questions.length,
      accuracy,
      timestamp: new Date().toISOString()
    });

    let recommendation = null;
    if (concept) {
      if (accuracy >= 80 && concept.status === "New") recommendation = "Learning";
      else if (accuracy >= 80 && concept.status === "Learning" && (concept.reviewCount || 0) >= 2) recommendation = "Mastered";
      else if (accuracy < 60 && concept.status === "Mastered") recommendation = "Learning";
    }

    render();
    modalFrame("Quiz complete!", escapeHtml(titleLabel), `
      <div class="metric-card" style="margin-bottom:14px">
        <div class="metric-top"><span>Your Score</span><span class="metric-icon">⚡</span></div>
        <div class="metric-value">${score} / ${questions.length} <span style="font-size:15px">(${accuracy}%)</span></div>
        <div class="metric-foot">Recorded in your Insights analytics</div>
      </div>
      ${recommendation ? `<div class="insight-highlight">Based on your ${accuracy}% score, we recommend updating <strong>${escapeHtml(concept.title)}</strong> to <strong>${recommendation}</strong>.</div>` : ""}
      <div class="modal-actions">
        <span></span>
        <div class="modal-actions-right">
          <button class="button button-quiet" type="button" data-action="close-modal">Close</button>
          ${recommendation ? `<button class="button button-primary" type="button" id="apply-quiz-status">Update to ${recommendation}</button>` : ""}
        </div>
      </div>`);

    const applyBtn = document.querySelector("#apply-quiz-status");
    if (applyBtn && concept && recommendation) {
      applyBtn.addEventListener("click", () => {
        const nextItems = items.map((c) => c.id === concept.id ? { ...c, status: recommendation } : c);
        if (saveItems(nextItems, `Updated “${concept.title}” to ${recommendation}.`)) closeModal();
      });
    }
  };

  renderQuestion();
}

function openTopicQuizPicker() {
  const categories = [...new Set(items.map((i) => i.category || "General"))].sort((a, b) => a.localeCompare(b));
  if (!categories.length) {
    showToast("Add some concepts first to take a topic quiz.", true);
    return;
  }
  modalFrame("Start a Topic Quiz", "Pick a category or quiz across your whole library.", `
    <form id="topic-quiz-form">
      <div class="form-field">
        <label for="topic-quiz-category">Category / Topic</label>
        <select class="form-control" id="topic-quiz-category" name="category">
          <option value="all">All categories</option>
          ${categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}
        </select>
      </div>
      <div class="modal-actions">
        <span></span>
        <div class="modal-actions-right">
          <button class="button button-quiet" type="button" data-action="close-modal">Cancel</button>
          <button class="button button-primary" type="submit">Start quiz</button>
        </div>
      </div>
    </form>`);
  document.querySelector("#topic-quiz-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const cat = new FormData(e.currentTarget).get("category");
    startQuiz({ category: String(cat || "all") });
  });
}

function openCustomQuizEditor(item) {
  const renderEditor = () => {
    const map = loadCustomQuizzes();
    const list = Array.isArray(map[item.id]) ? map[item.id] : [];
    modalFrame(`Custom Quiz: ${escapeHtml(item.title)}`, "Add custom questions saved in this browser.", `
      <div class="custom-quiz-list">
        ${list.length ? list.map((q, idx) => `
          <div class="category-row">
            <span><strong>[${escapeHtml(q.type.toUpperCase())}]</strong> ${escapeHtml(q.prompt)}</span>
            <button class="button-text" type="button" data-remove-cq="${idx}" style="color:var(--red)">Remove</button>
          </div>`).join("") : `<div class="empty-state">No custom questions yet. Auto-generated questions will be used as fallback.</div>`}
      </div>
      <form id="custom-quiz-form" style="border-top:1px solid #eef0ed;margin-top:12px;padding-top:12px">
        <div class="form-grid">
          <div class="form-field"><label for="cq-type">Question type</label><select class="form-control" id="cq-type" name="type"><option value="fill">Fill-in-the-blank</option><option value="tf">True / False</option><option value="explain">Self-explanation</option></select></div>
          <div class="form-field"><label for="cq-answer">Expected answer (or True/False)</label><input class="form-control" id="cq-answer" name="answer" placeholder="e.g. O(log n) or True"></div>
          <div class="form-field full"><label for="cq-prompt">Prompt</label><input class="form-control" id="cq-prompt" name="prompt" required placeholder="e.g. Binary search runs in ______ time."></div>
        </div>
        <div class="modal-actions">
          <span></span>
          <div class="modal-actions-right">
            <button class="button button-quiet" type="button" data-action="close-modal">Done</button>
            <button class="button button-primary" type="submit">+ Add question</button>
          </div>
        </div>
      </form>`, true);

    document.querySelectorAll("[data-remove-cq]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.removeCq);
        const nextMap = loadCustomQuizzes();
        const nextList = (nextMap[item.id] || []).filter((_, i) => i !== idx);
        if (nextList.length) nextMap[item.id] = nextList;
        else delete nextMap[item.id];
        saveCustomQuizzes(nextMap);
        renderEditor();
      });
    });

    document.querySelector("#custom-quiz-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const type = String(fd.get("type") || "fill");
      const prompt = String(fd.get("prompt") || "").trim();
      const answer = String(fd.get("answer") || "").trim();
      if (!prompt) return;
      const nextMap = loadCustomQuizzes();
      const entry = type === "explain"
        ? { type, prompt, keyPoints: item.content }
        : { type, prompt, answer: type === "tf" ? (answer.toLowerCase() === "false" ? "False" : "True") : answer };
      nextMap[item.id] = [...(nextMap[item.id] || []), entry];
      saveCustomQuizzes(nextMap);
      showToast("Custom quiz question saved.");
      renderEditor();
    });
  };
  renderEditor();
}

// ============================================================================
// EXPORT & STRICT SCHEMA IMPORT
// ============================================================================
function downloadFile(filename, content, mimeType) {
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`${filename} downloaded.`);
  } catch (error) {
    showToast(`Couldn't create the download: ${error.message}`, true);
  }
}

function exportJson() {
  downloadFile("learnlyt_data.json", JSON.stringify(items, null, 2), "application/json;charset=utf-8");
}

function exportReport() {
  const stats = statistics();
  const statusLines = Object.entries(stats.statusCounts).map(([status, count]) => `  - ${status}: ${count} concepts`).join("\n");
  const difficultyLines = Object.entries(stats.difficultyCounts).map(([difficulty, count]) => `  - ${difficulty}: ${count} concepts`).join("\n");
  const categoryLines = Object.entries(stats.categories).sort((a, b) => a[0].localeCompare(b[0])).map(([category, count]) => `  - ${category}: ${count}`).join("\n") || "  - No categories yet";
  const recentItems = [...items].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))).slice(0, 5);
  const recentLines = recentItems.map((item) => `  - [${item.id}] ${item.title} (${item.category}) · Added ${formatDisplayDate(item.createdAt)}`).join("\n") || "  - No concepts saved";
  const report = [
    "LEARNLYT KNOWLEDGE RETENTION REPORT",
    `Generated: ${new Date().toISOString()}`,
    "",
    `Total concepts: ${stats.total}`,
    `Total reviews: ${stats.totalReviews}`,
    `Daily streak: ${stats.streak} day(s)`,
    `Mastery rate: ${stats.masteryRate}%`,
    `Quiz accuracy: ${stats.quizAccuracy !== null ? `${stats.quizAccuracy}%` : "N/A"}`,
    `Due for review: ${stats.dueCount}`,
    "",
    "STATUS BREAKDOWN",
    statusLines,
    "",
    "DIFFICULTY BREAKDOWN",
    difficultyLines,
    "",
    "CATEGORIES",
    categoryLines,
    "",
    "RECENTLY ADDED",
    recentLines,
    ""
  ].join("\n");
  downloadFile("learnlyt_report.txt", report, "text/plain;charset=utf-8");
}

function validateStrictConcept(item, index) {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    throw new Error(`Item #${index + 1} must be a JSON object.`);
  }
  if (typeof item.id !== "string" || !item.id.trim()) {
    throw new Error(`Item #${index + 1} must have a non-empty string "id".`);
  }
  if (typeof item.title !== "string" || !item.title.trim()) {
    throw new Error(`Item #${index + 1} must have a non-empty string "title".`);
  }
  if (typeof item.content !== "string" || !item.content.trim()) {
    throw new Error(`Item #${index + 1} must have a non-empty string "content".`);
  }
  if (typeof item.category !== "string" || !item.category.trim()) {
    throw new Error(`Item #${index + 1} must have a non-empty string "category".`);
  }
  if (item.tags !== undefined && (!Array.isArray(item.tags) || !item.tags.every((t) => typeof t === "string"))) {
    throw new Error(`Item #${index + 1} "tags" must be an array of strings.`);
  }
  if (!["Easy", "Medium", "Hard"].includes(item.difficulty)) {
    throw new Error(`Item #${index + 1} "difficulty" must be Easy, Medium, or Hard.`);
  }
  if (!["New", "Learning", "Mastered"].includes(item.status)) {
    throw new Error(`Item #${index + 1} "status" must be New, Learning, or Mastered.`);
  }
  if (typeof item.reviewCount !== "number" || !Number.isFinite(item.reviewCount) || item.reviewCount < 0) {
    throw new Error(`Item #${index + 1} "reviewCount" must be a non-negative number.`);
  }
  if (typeof item.createdAt !== "string" || Number.isNaN(Date.parse(item.createdAt))) {
    throw new Error(`Item #${index + 1} "createdAt" must be a valid ISO timestamp.`);
  }
  if (item.lastReviewedAt !== null && (typeof item.lastReviewedAt !== "string" || Number.isNaN(Date.parse(item.lastReviewedAt)))) {
    throw new Error(`Item #${index + 1} "lastReviewedAt" must be null or a valid ISO timestamp.`);
  }
  return {
    id: item.id.trim(),
    title: item.title.trim(),
    content: item.content.trim(),
    category: item.category.trim(),
    tags: item.tags ? item.tags.map((t) => t.trim()).filter(Boolean) : [],
    difficulty: item.difficulty,
    status: item.status,
    reviewCount: item.reviewCount,
    createdAt: item.createdAt,
    lastReviewedAt: item.lastReviewedAt
  };
}

function importJson(file) {
  const reader = new FileReader();
  reader.addEventListener("error", () => showToast("Couldn't read the selected JSON file.", true), { once: true });
  reader.addEventListener("load", () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!Array.isArray(parsed)) throw new Error("Expected a JSON array of concept objects.");
      const seenIds = new Set();
      const validated = parsed.map((entry, idx) => {
        const valid = validateStrictConcept(entry, idx);
        if (seenIds.has(valid.id)) throw new Error(`Duplicate id "${valid.id}" in import file.`);
        seenIds.add(valid.id);
        return valid;
      });
      modalFrame("Import validated", `Found ${validated.length} valid concept${validated.length === 1 ? "" : "s"}.`, `
        <div class="insight-highlight" style="margin-top:0">Choose how to apply these concepts to your current library (${items.length} existing).</div>
        <div class="modal-actions">
          <span></span>
          <div class="modal-actions-right">
            <button class="button button-quiet" type="button" data-action="close-modal">Cancel</button>
            <button class="button button-quiet" type="button" id="import-merge-btn">Merge with existing</button>
            <button class="button button-primary" type="button" id="import-replace-btn">Replace all data</button>
          </div>
        </div>`);

      document.querySelector("#import-merge-btn").addEventListener("click", () => {
        const byId = new Map(items.map((it) => [it.id, it]));
        for (const incoming of validated) byId.set(incoming.id, incoming);
        if (saveItems([...byId.values()], `Merged ${validated.length} concept(s).`)) {
          closeModal();
          navigate(currentPage);
        }
      });

      document.querySelector("#import-replace-btn").addEventListener("click", () => {
        if (saveItems(validated, `Replaced library with ${validated.length} concept(s).`)) {
          closeModal();
          navigate(currentPage);
        }
      });
    } catch (error) {
      showToast(`Import failed: ${error.message}`, true);
    }
  }, { once: true });
  reader.readAsText(file);
}

// ============================================================================
// GLOBAL EVENT LISTENERS & KEYBOARD SHORTCUTS
// ============================================================================
document.addEventListener("click", (event) => {
  const wikiBtn = event.target.closest("[data-wiki-title]");
  if (wikiBtn) {
    const match = items.find((c) => String(c.title || "").trim().toLowerCase() === wikiBtn.dataset.wikiTitle.trim().toLowerCase());
    if (match) { closeModal(); openDetail(match); }
    else showToast(`No note titled “${wikiBtn.dataset.wikiTitle}” found yet.`, true);
    return;
  }
  const confBtn = event.target.closest("[data-confidence]");
  if (confBtn) {
    recordConfidenceReview(confBtn.dataset.id, confBtn.dataset.confidence);
    return;
  }
  const target = event.target.closest("[data-action], [data-page]");
  if (!target) return;
  if (target.dataset.page) {
    event.preventDefault();
    navigate(target.dataset.page);
    return;
  }
  const action = target.dataset.action;
  const id = target.dataset.id;
  const item = items.find((candidate) => String(candidate.id) === String(id));
  if (action === "add") openItemForm();
  else if (action === "view" && item) openDetail(item);
  else if (action === "edit" && item) { closeModal(); openItemForm(item); }
  else if (action === "review" && item) { closeModal(); openReview(item); }
  else if (action === "reveal-recall" && item) { revealedRecallIds.add(item.id); render(); }
  else if (action === "hide-recall" && item) { revealedRecallIds.delete(item.id); render(); }
  else if (target.dataset.confidence && item) { recordConfidenceReview(item.id, target.dataset.confidence); }
  else if (target.dataset.wikiTitle) {
    const match = items.find((c) => String(c.title || "").trim().toLowerCase() === target.dataset.wikiTitle.trim().toLowerCase());
    if (match) { closeModal(); openDetail(match); }
    else showToast(`No note titled “${target.dataset.wikiTitle}” found yet.`, true);
  }
  else if (action === "sync-json") syncFromLearnLytJson();
  else if (action === "quiz-note" && item) { closeModal(); startQuiz({ concept: item }); }
  else if (action === "quiz-category") { closeModal(); startQuiz({ category: target.dataset.category || "all" }); }
  else if (action === "topic-quiz") openTopicQuizPicker();
  else if (action === "smart-analyze") openSmartAnalyze();
  else if (action === "custom-quiz" && item) { closeModal(); openCustomQuizEditor(item); }
  else if (action === "delete" && item) confirmDelete(item);
  else if (action === "confirm-delete" && item) {
    if (saveItems(items.filter((candidate) => candidate.id !== item.id), "Concept deleted.")) closeModal();
  } else if (action === "reset-demo") confirmResetDemo();
  else if (action === "confirm-reset-demo") {
    revealedRecallIds.clear();
    if (saveItems(createStarterItems(), "Library reset to demo data.")) closeModal();
  } else if (action === "close-modal") closeModal();
  else if (action === "backdrop-close" && event.target === target) closeModal();
  else if (action === "export-json") exportJson();
  else if (action === "export-report") exportReport();
});

document.querySelector("#import-button").addEventListener("click", () => document.querySelector("#import-file").click());
document.querySelector("#import-file").addEventListener("change", (event) => {
  const [file] = event.target.files;
  if (file) importJson(file);
  event.target.value = "";
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeModal();
    return;
  }
  if (event.code === "Space" || event.key === " ") {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const modalReveal = document.querySelector("#modal-reveal-btn");
    if (modalReveal) {
      event.preventDefault();
      modalReveal.click();
      return;
    }
    if (!modalRoot.innerHTML && currentPage === "review") {
      const nextReveal = document.querySelector('[data-action="reveal-recall"]');
      if (nextReveal) {
        event.preventDefault();
        nextReveal.click();
      }
    }
  }
});

items = loadItems();
render();

// ============================================================================
// BASELINE MOTION, LENIS SMOOTH SCROLL, ADAPTIVE REM & LOADER
// ============================================================================
(function initBaselineExperience() {
  window.scrollTo(0, 0);

  // 1. Adaptive rem scale-up above 1920px
  const FONT_BASE = 16;
  const BASE_W = 1920;
  const COEF = 0.6666;
  function updateRootFontSize() {
    const html = document.documentElement;
    const reduction = ((BASE_W - window.innerWidth) / BASE_W) * 100 * COEF;
    const size = FONT_BASE - (FONT_BASE * reduction) / 100;
    if (size > FONT_BASE) {
      html.style.fontSize = size + "px";
    } else {
      html.style.removeProperty("font-size");
    }
  }
  updateRootFontSize();
  window.addEventListener("resize", updateRootFontSize);

  // 2. Lenis smooth scroll + scroll lock
  const lenis = new Lenis({ smoothWheel: true });
  let scrollLockCount = 0;

  window.__lockScroll = () => {
    scrollLockCount += 1;
    lenis.stop();
    document.documentElement.classList.add("scroll-locked");
  };

  window.__unlockScroll = () => {
    scrollLockCount = Math.max(0, scrollLockCount - 1);
    if (scrollLockCount === 0) {
      document.documentElement.classList.remove("scroll-locked");
      lenis.start();
    }
  };

  // 3. Tiny rAF spring helper
  const activeSprings = new Set();
  function runSpring({ from, to, tension = 200, friction = 22, onUpdate, onComplete }) {
    const state = { x: from, v: 0, target: to, tension, friction, onUpdate, onComplete };
    activeSprings.add(state);
    return state;
  }

  let lastTime = performance.now();
  function rafLoop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    lenis.raf(now);

    for (const s of activeSprings) {
      const accel = -s.tension * (s.x - s.target) - s.friction * s.v;
      s.v += accel * dt;
      s.x += s.v * dt;
      s.onUpdate(s.x);
      if (Math.abs(s.x - s.target) < 0.002 && Math.abs(s.v) < 0.01) {
        s.onUpdate(s.target);
        activeSprings.delete(s);
        if (s.onComplete) s.onComplete();
      }
    }
    requestAnimationFrame(rafLoop);
  }
  requestAnimationFrame(rafLoop);

  // 4. Prepare word clip-mask for hero title
  const heroTitle = document.querySelector("[data-reveal-words]");
  if (heroTitle) {
    const words = heroTitle.textContent.trim().split(/\s+/);
    heroTitle.innerHTML = words
      .map((w) => `<span class="clip-word"><span class="clip-inner">${escapeHtml(w)}</span></span>`)
      .join(" ");
  }

  function revealHeroContent() {
    const heroCardEl = document.querySelector(".hero-card");
    if (heroCardEl) {
      heroCardEl.classList.add("is-dropped", "is-content-revealed");
    }
    if (heroTitle) {
      heroTitle.querySelectorAll(".clip-inner").forEach((el, idx) => {
        el.style.transitionDuration = "950ms";
        el.style.transitionDelay = `${180 + idx * 120}ms`;
        el.classList.add("is-revealed");
      });
    }
    document.querySelectorAll(".hero-tagline .clip-inner").forEach((el, idx) => {
      el.style.transitionDuration = "850ms";
      el.style.transitionDelay = `${360 + idx * 100}ms`;
      el.classList.add("is-revealed");
    });
    document.querySelectorAll("[data-inview]").forEach((el) => {
      const rawDelay = Number(el.dataset.delay || 0);
      const delay = Math.round(rawDelay * 0.55);
      el.style.opacity = "0";
      el.style.transform = "translateY(-36px) scale(0.94)";
      setTimeout(() => {
        runSpring({
          from: 0,
          to: 1,
          tension: 195,
          friction: 22,
          onUpdate: (p) => {
            const clamped = Math.max(0, Math.min(1, p));
            const curY = (1 - p) * -36;
            const curScale = 0.94 + 0.06 * p;
            el.style.opacity = String(clamped);
            el.style.transform = `translateY(${curY}px) scale(${curScale})`;
          },
          onComplete: () => {
            el.style.opacity = "1";
            el.style.transform = "";
          }
        });
      }, delay);
    });
  }

  // 5. IntersectionObserver for footer / scroll-triggered clip lines
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.querySelectorAll(".clip-inner").forEach((el, idx) => {
          el.style.transitionDuration = "950ms";
          el.style.transitionDelay = `${idx * 120}ms`;
          el.classList.add("is-revealed");
        });
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.2 }
  );
  document.querySelectorAll(".site-footer [data-reveal-lines]").forEach((el) => observer.observe(el));

  // 5b. Workspace content spring & clip-mask animations
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let workspaceObserver = null;

  function setupWorkspaceAnimations(root = pageContent) {
    if (!root || reducedMotion) return;
    if (workspaceObserver) workspaceObserver.disconnect();

    // Clip-mask word reveal for section headings
    root.querySelectorAll(".welcome-copy h1, .page-heading h1").forEach((heading) => {
      if (heading.dataset.clipReady) return;
      heading.dataset.clipReady = "1";
      const words = heading.textContent.trim().split(/\s+/);
      heading.innerHTML = words
        .map((w) => `<span class="clip-word"><span class="clip-inner">${escapeHtml(w)}</span></span>`)
        .join(" ");
    });

    const targets = [];
    const addTargets = (selector, opts) => {
      root.querySelectorAll(selector).forEach((el, idx) => {
        if (el.dataset.animDone) return;
        el.style.opacity = "0";
        el.style.transform = `translateY(${opts.y}px) scale(${opts.scale ?? 1})`;
        targets.push({ el, delay: idx * opts.stagger, ...opts });
      });
    };

    addTargets(".welcome-panel", { y: 44, scale: 0.95, stagger: 0, tension: 175, friction: 17 });
    addTargets(".metric-card", { y: 48, scale: 0.94, stagger: 110, tension: 170, friction: 16 });
    addTargets(".panel, .due-card, .analytics-panel", { y: 48, scale: 0.95, stagger: 120, tension: 170, friction: 17 });
    addTargets(".note-card", { y: 52, scale: 0.93, stagger: 95, tension: 165, friction: 16 });
    addTargets(".recent-item, .category-row, .insight-highlight", { y: 26, scale: 0.98, stagger: 65, tension: 190, friction: 18 });

    // Count-up animation on metric values
    root.querySelectorAll(".metric-value").forEach((valEl, idx) => {
      if (valEl.dataset.counted) return;
      valEl.dataset.counted = "1";
      const raw = valEl.textContent.trim();
      const match = raw.match(/^(\d+)(.*)$/);
      if (!match) return;
      const targetNum = parseInt(match[1], 10);
      const suffix = match[2] || "";
      if (targetNum <= 0) return;
      valEl.textContent = `0${suffix}`;
      setTimeout(() => {
        runSpring({
          from: 0,
          to: targetNum,
          tension: 120,
          friction: 18,
          onUpdate: (v) => {
            valEl.textContent = `${Math.round(Math.max(0, v))}${suffix}`;
          }
        });
      }, idx * 100);
    });

    // Prepare chart bar animations
    root.querySelectorAll(".chart-fill").forEach((bar, idx) => {
      if (bar.dataset.barDone) return;
      const targetWidth = bar.style.width || "0%";
      bar.dataset.targetWidth = targetWidth;
      bar.style.width = "0%";
      bar.style.transition = `width 850ms cubic-bezier(0.16, 1, 0.3, 1) ${idx * 70}ms`;
    });

    // Hover spring on note cards (disabled <= 768px)
    root.querySelectorAll(".note-card").forEach((card) => {
      if (card.dataset.hoverBound) return;
      card.dataset.hoverBound = "1";
      card.addEventListener("pointerenter", () => {
        if (window.innerWidth <= 768) return;
        runSpring({
          from: 0,
          to: 1,
          tension: 260,
          friction: 17,
          onUpdate: (p) => {
            card.style.transform = `translateY(${p * -8}px) scale(${1 + p * 0.02})`;
          }
        });
      });
      card.addEventListener("pointerleave", () => {
        if (window.innerWidth <= 768) return;
        runSpring({
          from: 1,
          to: 0,
          tension: 260,
          friction: 18,
          onUpdate: (p) => {
            card.style.transform = `translateY(${p * -8}px) scale(${1 + p * 0.02})`;
          }
        });
      });
    });

    const targetMap = new Map(targets.map((t) => [t.el, t]));

    workspaceObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          workspaceObserver.unobserve(el);

          if (el.matches(".welcome-copy h1, .page-heading h1")) {
            el.querySelectorAll(".clip-inner").forEach((word, i) => {
              word.style.transitionDuration = "900ms";
              word.style.transitionDelay = `${i * 90}ms`;
              word.classList.add("is-revealed");
            });
            return;
          }

          if (el.classList.contains("chart-fill")) {
            el.dataset.barDone = "1";
            requestAnimationFrame(() => {
              el.style.width = el.dataset.targetWidth || "0%";
            });
            return;
          }

          const cfg = targetMap.get(el);
          if (!cfg || el.dataset.animDone) return;
          el.dataset.animDone = "1";
          setTimeout(() => {
            runSpring({
              from: 0,
              to: 1,
              tension: cfg.tension,
              friction: cfg.friction,
              onUpdate: (p) => {
                const clamped = Math.max(0, Math.min(1, p));
                const curY = (1 - p) * cfg.y;
                const curScale = (cfg.scale ?? 1) + (1 - (cfg.scale ?? 1)) * p;
                el.style.opacity = String(clamped);
                el.style.transform = `translateY(${curY}px) scale(${curScale})`;
              },
              onComplete: () => {
                el.style.opacity = "1";
                el.style.transform = "";
              }
            });
          }, cfg.delay);
        });
      },
      { threshold: 0.06 }
    );

    root.querySelectorAll(".welcome-copy h1, .page-heading h1, .chart-fill").forEach((el) => workspaceObserver.observe(el));
    targets.forEach((t) => workspaceObserver.observe(t.el));
  }

  window.__animateWorkspace = setupWorkspaceAnimations;

  // Hero background subtle scroll parallax
  const heroCard = document.querySelector(".hero-card");
  const heroGlow = document.querySelector(".hero-glow");
  if (heroCard && heroGlow && !reducedMotion) {
    lenis.on("scroll", () => {
      const rect = heroCard.getBoundingClientRect();
      const progress = Math.max(0, Math.min(1, -rect.top / Math.max(1, rect.height)));
      heroGlow.style.transform = `translateY(${progress * 10}%) scale(${1 + progress * 0.04})`;
    });
  }

  // 6. Pill arrow hover springs (disabled <= 768px)
  document.querySelectorAll(".pill-btn").forEach((btn) => {
    const arrow = btn.querySelector(".pill-arrow");
    if (!arrow) return;
    btn.addEventListener("pointerenter", () => {
      if (window.innerWidth <= 768) return;
      runSpring({ from: 0, to: 5, tension: 320, friction: 20, onUpdate: (x) => (arrow.style.transform = `translateX(${x}px)`) });
    });
    btn.addEventListener("pointerleave", () => {
      if (window.innerWidth <= 768) return;
      runSpring({ from: 5, to: 0, tension: 320, friction: 20, onUpdate: (x) => (arrow.style.transform = `translateX(${x}px)`) });
    });
  });

  // 7. Fullscreen Menu Overlay
  const menuOverlay = document.querySelector("#menu-overlay");
  const menuOpenBtn = document.querySelector("#menu-open-btn");
  const menuCloseBtn = document.querySelector("#menu-close-btn");
  const menuBackdrop = document.querySelector("#menu-backdrop");

  function openMenu() {
    if (!menuOverlay) return;
    window.__lockScroll();
    menuOverlay.classList.add("is-open");
    menuOverlay.setAttribute("aria-hidden", "false");
    menuOpenBtn?.setAttribute("aria-expanded", "true");
  }

  function closeMenu() {
    if (!menuOverlay || !menuOverlay.classList.contains("is-open")) return;
    menuOverlay.classList.remove("is-open");
    menuOverlay.setAttribute("aria-hidden", "true");
    menuOpenBtn?.setAttribute("aria-expanded", "false");
    window.__unlockScroll();
  }

  menuOpenBtn?.addEventListener("click", openMenu);
  menuCloseBtn?.addEventListener("click", closeMenu);
  menuBackdrop?.addEventListener("click", closeMenu);
  menuOverlay?.querySelectorAll(".menu-link").forEach((link) => {
    link.addEventListener("click", () => closeMenu());
  });
  document.querySelector("#menu-add-btn")?.addEventListener("click", () => {
    closeMenu();
    openItemForm();
  });
  document.querySelector("#menu-import-btn")?.addEventListener("click", () => {
    closeMenu();
    document.querySelector("#import-file")?.click();
  });
  document.querySelector("#menu-reset-btn")?.addEventListener("click", () => {
    closeMenu();
    confirmResetDemo();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  });

  // 8. One Centered Circle -> Spreads to Reveal Entire Page & Hero Pops Down
  const loader = document.querySelector("#intro-loader");
  if (loader) loader.remove();

  const pageFrame = document.querySelector(".page-frame");
  if (heroCard && pageFrame && !reducedMotion) {
    const frameRect = pageFrame.getBoundingClientRect();
    const heroRect = heroCard.getBoundingClientRect();
    const startY = Math.round(window.innerHeight / 2 - (heroRect.top + heroRect.height / 2));
    const centerX = Math.round(frameRect.width / 2);
    const centerY = Math.round(window.innerHeight / 2 - frameRect.top);
    const startRadius = 90;
    const endRadius = Math.ceil(Math.hypot(frameRect.width, Math.max(window.innerHeight, frameRect.height)));

    // Start with one centered blue circle on a clean white canvas
    heroCard.style.transform = `translateY(${startY}px)`;
    pageFrame.style.clipPath = `circle(${startRadius}px at ${centerX}px ${centerY}px)`;

    // Spread the single centered circle outward to reveal all page contents
    // while the blue hero card glides back to its original top position
    setTimeout(() => {
      setupWorkspaceAnimations();
      runSpring({
        from: 0,
        to: 1,
        tension: 115,
        friction: 19,
        onUpdate: (p) => {
          const clamped = Math.max(0, Math.min(1, p));
          const curY = (1 - p) * startY;
          const curRadius = startRadius + clamped * (endRadius - startRadius);
          heroCard.style.transform = `translateY(${curY}px)`;
          pageFrame.style.clipPath = `circle(${curRadius}px at ${centerX}px ${centerY}px)`;
        },
        onComplete: () => {
          heroCard.style.transform = "";
          pageFrame.style.clipPath = "";
          heroCard.classList.add("is-dropped");
        }
      });

      setTimeout(() => {
        revealHeroContent();
      }, 360);
    }, 450);
  } else {
    heroCard?.classList.add("is-dropped");
    setupWorkspaceAnimations();
    revealHeroContent();
  }
})();

// ============================================================================
// SYNC LEARNLYT_DATA.JSON, THEME TOGGLE, FOCUS TIMER, COMMAND PALETTE & PWA
// ============================================================================
async function syncFromLearnLytJson() {
  try {
    const res = await fetch("./learnlyt_data.json", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error("Expected JSON array");
    const normalized = data.map(normalizeLegacyItem);
    const byTitle = new Set(items.map((i) => i.title.toLowerCase()));
    const fresh = normalized.filter((n) => !byTitle.has(n.title.toLowerCase()));
    if (!fresh.length) {
      showToast("Library is already in sync with learnlyt_data.json.");
      return;
    }
    saveItems([...items, ...fresh], `Synced ${fresh.length} new concept(s) from learnlyt_data.json.`);
  } catch (err) {
    showToast(`Could not sync learnlyt_data.json: ${err.message}`, true);
  }
}

// Dark Mode Toggle
(function initThemeToggle() {
  const THEME_KEY = "learnlyt-theme-v1";
  const btn = document.querySelector("#theme-toggle-btn");
  const icon = document.querySelector("#theme-icon");
  const applyTheme = (theme) => {
    document.documentElement.setAttribute("data-theme", theme);
    if (icon) icon.textContent = theme === "dark" ? "☀" : "☾";
  };
  const saved = localStorage.getItem(THEME_KEY) || "light";
  applyTheme(saved);
  btn?.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
  });
})();

// Focus Timer (Pomodoro 25:00)
(function initFocusTimer() {
  const btn = document.querySelector("#focus-timer-btn");
  const display = document.querySelector("#focus-timer-display");
  if (!btn || !display) return;
  const DEFAULT_SEC = 25 * 60;
  let remaining = DEFAULT_SEC;
  let intervalId = null;

  const renderTime = () => {
    const m = String(Math.floor(remaining / 60)).padStart(2, "0");
    const s = String(remaining % 60).padStart(2, "0");
    display.textContent = `${m}:${s}`;
  };

  btn.addEventListener("click", () => {
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
      btn.classList.remove("is-running");
      return;
    }
    btn.classList.add("is-running");
    intervalId = setInterval(() => {
      remaining -= 1;
      renderTime();
      if (remaining <= 0) {
        clearInterval(intervalId);
        intervalId = null;
        remaining = DEFAULT_SEC;
        btn.classList.remove("is-running");
        renderTime();
        showToast("Focus session complete! Great work.");
      }
    }, 1000);
  });

  btn.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    if (intervalId) { clearInterval(intervalId); intervalId = null; }
    remaining = DEFAULT_SEC;
    btn.classList.remove("is-running");
    renderTime();
    showToast("Focus timer reset to 25:00.");
  });
})();

// Command Palette (Ctrl+K / Cmd+K)
(function initCommandPalette() {
  const overlay = document.querySelector("#cmd-palette-overlay");
  const backdrop = document.querySelector("#cmd-backdrop");
  const input = document.querySelector("#cmd-input");
  const results = document.querySelector("#cmd-results");
  const trigger = document.querySelector("#cmd-palette-btn");
  if (!overlay || !input || !results) return;

  const renderResults = (query = "") => {
    const q = query.trim().toLowerCase();
    const actions = [
      { label: "Go to Overview", meta: "Page", run: () => navigate("dashboard") },
      { label: "Go to My library", meta: "Page", run: () => navigate("library") },
      { label: "Go to Review queue", meta: "Page", run: () => navigate("review") },
      { label: "Go to Insights", meta: "Page", run: () => navigate("analytics") },
      { label: "Add a new note", meta: "Action", run: () => openItemForm() },
      { label: "Start Quick Quiz", meta: "Action", run: () => startQuiz({ category: "all" }) },
      { label: "Smart Analyze Topics", meta: "Analyze", run: () => openSmartAnalyze() },
      { label: "Toggle Dark Mode", meta: "Theme", run: () => document.querySelector("#theme-toggle-btn")?.click() },
      { label: "Sync from learnlyt_data.json", meta: "Sync", run: () => syncFromLearnLytJson() }
    ];
    const matchedNotes = items
      .filter((i) => !q || i.title.toLowerCase().includes(q) || (i.category || "").toLowerCase().includes(q))
      .slice(0, 6)
      .map((i) => ({ label: i.title, meta: i.category || "Note", run: () => openDetail(i) }));
    const matchedActions = actions.filter((a) => !q || a.label.toLowerCase().includes(q));
    const combined = [...matchedNotes, ...matchedActions];

    results.innerHTML = combined.length
      ? combined.map((entry, idx) => `<button type="button" class="cmd-item" data-cmd-idx="${idx}"><span>${escapeHtml(entry.label)}</span><span class="cmd-item-meta">${escapeHtml(entry.meta)}</span></button>`).join("")
      : `<div class="empty-state">No matching notes or commands.</div>`;

    results.querySelectorAll("[data-cmd-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const entry = combined[Number(btn.dataset.cmdIdx)];
        closePalette();
        if (entry) entry.run();
      });
    });
  };

  const openPalette = () => {
    window.__lockScroll?.();
    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");
    input.value = "";
    renderResults("");
    setTimeout(() => input.focus(), 40);
  };

  const closePalette = () => {
    if (!overlay.classList.contains("is-open")) return;
    overlay.classList.remove("is-open");
    overlay.setAttribute("aria-hidden", "true");
    window.__unlockScroll?.();
  };

  trigger?.addEventListener("click", openPalette);
  backdrop?.addEventListener("click", closePalette);
  input.addEventListener("input", () => renderResults(input.value));
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (overlay.classList.contains("is-open")) closePalette();
      else openPalette();
    } else if (e.key === "Escape") {
      closePalette();
    }
  });
})();

// ============================================================================
// SMART ANALYZE (CLIENT-SIDE TOPIC & RETENTION ANALYZER)
// ============================================================================
function analyzeTopics() {
  if (!items.length) return { overallScore: 0, topics: [], topKeywords: [], recommendations: [] };
  const dueIds = new Set(dueItems(items).map((d) => d.id));
  const quizScores = loadQuizScores();
  const byCategory = new Map();

  for (const item of items) {
    const cat = item.category || "General";
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat).push(item);
  }

  const topics = [...byCategory.entries()].map(([name, notes]) => {
    const total = notes.length;
    const mastered = notes.filter((n) => n.status === "Mastered").length;
    const learning = notes.filter((n) => n.status === "Learning").length;
    const dueCount = notes.filter((n) => dueIds.has(n.id)).length;
    const hardCount = notes.filter((n) => n.difficulty === "Hard").length;
    const avgReviews = notes.reduce((s, n) => s + (Number(n.reviewCount) || 0), 0) / total;
    const catQuizzes = quizScores.filter((q) => q.category === name);
    const quizAvg = catQuizzes.length
      ? Math.round(catQuizzes.reduce((s, q) => s + (q.accuracy || 0), 0) / catQuizzes.length)
      : null;

    // Health score (0-100): weighted mastery + learning + review consistency - overdue penalty
    const masteryPart = (mastered / total) * 55;
    const learningPart = (learning / total) * 25;
    const reviewPart = Math.min(20, avgReviews * 6);
    const overduePenalty = (dueCount / total) * 18;
    const health = Math.max(8, Math.min(100, Math.round(masteryPart + learningPart + reviewPart - overduePenalty + 15)));

    return { name, total, mastered, learning, dueCount, hardCount, avgReviews: avgReviews.toFixed(1), quizAvg, health };
  }).sort((a, b) => a.health - b.health);

  const overallScore = Math.round(topics.reduce((s, t) => s + t.health, 0) / topics.length);

  // Extract recurring keywords / tags across notes
  const tagCounts = new Map();
  for (const item of items) {
    for (const t of item.tags || []) {
      const k = String(t).toLowerCase();
      tagCounts.set(k, (tagCounts.get(k) || 0) + 1);
    }
  }
  const topKeywords = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k);

  // Build actionable recommendations
  const recommendations = [];
  const weakest = topics[0];
  if (weakest && weakest.health < 75) {
    recommendations.push({
      text: `Focus on “${weakest.name}” (${weakest.health}% health · ${weakest.dueCount} due)`,
      btnLabel: "Quiz topic",
      run: () => { closeModal(); startQuiz({ category: weakest.name }); }
    });
  }
  const thinNote = items.find((i) => String(i.content || "").trim().length < 45);
  if (thinNote) {
    recommendations.push({
      text: `Expand short note “${thinNote.title}” with examples or [[links]]`,
      btnLabel: "Edit note",
      run: () => { closeModal(); openItemForm(thinNote); }
    });
  }
  if (dueIds.size > 0) {
    recommendations.push({
      text: `${dueIds.size} concept${dueIds.size === 1 ? "" : "s"} waiting in your Review Queue`,
      btnLabel: "Open queue",
      run: () => { closeModal(); navigate("review"); }
    });
  }

  return { overallScore, topics, topKeywords, recommendations };
}

function openSmartAnalyze() {
  const report = analyzeTopics();
  if (!report.topics.length) {
    showToast("Add at least one note before running Smart Analyze.", true);
    return;
  }
  const strongest = report.topics[report.topics.length - 1];
  const weakest = report.topics[0];

  modalFrame(
    "Smart Topic Analyze",
    "Live breakdown of topic mastery, retention gaps, and next study steps.",
    `
      <div class="smart-summary-banner">
        <div>
          <div class="eyebrow eyebrow-light"><span class="eyebrow-dot"></span>LIBRARY HEALTH</div>
          <p style="margin-top:0.5rem;font-size:0.9rem;opacity:0.9">
            Strongest: <strong>${escapeHtml(strongest.name)}</strong> (${strongest.health}%)
            ${weakest.name !== strongest.name ? ` · Needs focus: <strong>${escapeHtml(weakest.name)}</strong> (${weakest.health}%)` : ""}
          </p>
        </div>
        <div class="smart-score-badge">
          <strong>${report.overallScore}%</strong>
          <small>Overall</small>
        </div>
      </div>

      <div class="eyebrow" style="margin-bottom:0.65rem">TOPIC BREAKDOWN</div>
      <div class="topic-health-list">
        ${report.topics.map((t) => `
          <div class="topic-health-card">
            <div class="topic-health-top">
              <strong>${escapeHtml(t.name)}</strong>
              <span class="status-pill ${t.health >= 75 ? "status-mastered" : t.health >= 45 ? "status-learning" : "status-new"}">${t.health}% health</span>
            </div>
            <div class="chart-track">
              <div class="chart-fill ${t.health >= 75 ? "" : t.health >= 45 ? "status-learning-fill" : "diff-hard-fill"}" style="width:${t.health}%"></div>
            </div>
            <div class="topic-health-meta">
              <span>${t.total} note${t.total === 1 ? "" : "s"}</span>
              <span>${t.mastered} mastered</span>
              <span>${t.dueCount} due</span>
              <span>Avg ${t.avgReviews} reviews</span>
              ${t.quizAvg !== null ? `<span>Quiz ${t.quizAvg}%</span>` : ""}
            </div>
          </div>
        `).join("")}
      </div>

      ${report.topKeywords.length ? `
        <div style="margin-bottom:1.1rem">
          <div class="eyebrow" style="margin-bottom:0.45rem">TOP TAG CLUSTERS</div>
          <div class="tag-row">${report.topKeywords.map((k) => `<span class="tag-chip">#${escapeHtml(k)}</span>`).join("")}</div>
        </div>` : ""}

      ${report.recommendations.length ? `
        <div>
          <div class="eyebrow" style="margin-bottom:0.55rem">RECOMMENDED NEXT STEPS</div>
          <div class="smart-recs">
            ${report.recommendations.map((r, idx) => `
              <div class="smart-rec-item">
                <span>${escapeHtml(r.text)}</span>
                <button type="button" class="button button-primary button-small" data-smart-rec="${idx}">${escapeHtml(r.btnLabel)}</button>
              </div>
            `).join("")}
          </div>
        </div>` : ""}
    `,
    true
  );

  modalRoot.querySelectorAll("[data-smart-rec]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rec = report.recommendations[Number(btn.dataset.smartRec)];
      if (rec) rec.run();
    });
  });
}

// PWA Service Worker Registration
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
