"use strict";

const STORAGE_KEY = "learnlyt-items-v1";
const starterItems = [
  {
    id: 1,
    title: "Binary Search",
    content: "Divide and conquer search on sorted arrays in O(log n) time.",
    category: "Algorithms",
    difficulty: "Medium",
    date_added: "2026-10-31 10:31",
    last_reviewed: "2026-10-31 10:31",
    review_count: 1,
    status: "Learning"
  },
  {
    id: 2,
    title: "List Comprehension",
    content: "[expr for x in iterable if cond] concise list creation",
    category: "Python",
    difficulty: "Easy",
    date_added: "2026-10-31 10:31",
    last_reviewed: "Never",
    review_count: 0,
    status: "New"
  },
  {
    id: 3,
    title: "Euler Totient Function",
    content: "Counts positive integers up to n that are relatively prime to n.",
    category: "Maths",
    difficulty: "Hard",
    date_added: "2026-10-31 10:31",
    last_reviewed: "Never",
    review_count: 0,
    status: "New"
  }
];

let items = [];
let currentPage = "dashboard";
let toastTimer;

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

function loadItems() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === null) return structuredClone(starterItems);
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error("Saved library data must be a JSON array.");
    return parsed;
  } catch (error) {
    showToast(`Couldn't load saved notes: ${error.message}`, true);
    return structuredClone(starterItems);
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

function dateStamp(date = new Date()) {
  const pad = (number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseStamp(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(String(value || ""));
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]));
}

function daysSinceReview(value) {
  const reviewedAt = parseStamp(value);
  if (!reviewedAt || Number.isNaN(reviewedAt.getTime())) return null;
  return Math.floor((Date.now() - reviewedAt.getTime()) / 86400000);
}

function dueItems(source = items) {
  return source.flatMap((item) => {
    const lastReviewed = item.last_reviewed;
    if (!lastReviewed || lastReviewed === "Never") {
      return [{ ...item, due_reason: "Never reviewed · ready for a first review" }];
    }
    const days = daysSinceReview(lastReviewed);
    if (days === null) return [{ ...item, due_reason: "Scheduled revision" }];
    if (days >= 3) return [{ ...item, due_reason: `Reviewed ${days} day${days === 1 ? "" : "s"} ago · spaced review due` }];
    if (["New", "Learning"].includes(item.status) && days >= 1) {
      return [{ ...item, due_reason: "Active concept · daily retention" }];
    }
    return [];
  });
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
    totalReviews += Number(item.review_count) || 0;
  }
  const total = items.length;
  return {
    total,
    statusCounts,
    difficultyCounts,
    categories,
    totalReviews,
    dueCount: dueItems().length,
    masteryRate: total ? Math.round((statusCounts.Mastered / total) * 100) : 0
  };
}

function statusClass(status) {
  return `status-${String(status || "New").toLowerCase()}`;
}

function difficultyClass(difficulty) {
  return `difficulty-${String(difficulty || "Medium").toLowerCase()}`;
}

function relativeDate(value) {
  if (!value || value === "Never") return "Not reviewed yet";
  return `Reviewed ${value}`;
}

function noteCard(item, showReason = false) {
  const id = Number(item.id);
  return `
    <article class="note-card">
      <div class="note-card-top">
        <span class="category-label">${escapeHtml(item.category || "General")}</span>
        <span class="status-pill ${statusClass(item.status)}">${escapeHtml(item.status || "New")}</span>
      </div>
      <h3>${escapeHtml(item.title || "Untitled")}</h3>
      <p class="note-content">${escapeHtml(item.content || "")}</p>
      ${showReason ? `<div class="review-reason">${escapeHtml(item.due_reason)}</div>` : ""}
      <div class="note-card-bottom">
        <div class="note-card-tags">
          <span class="difficulty-pill ${difficultyClass(item.difficulty)}">${escapeHtml(item.difficulty || "Medium")}</span>
          <span class="note-date">${Number(item.review_count) || 0} review${Number(item.review_count) === 1 ? "" : "s"}</span>
        </div>
        <button class="button-text" data-action="view" data-id="${id}" aria-label="View ${escapeHtml(item.title)}">Open&nbsp;↗</button>
      </div>
      <div class="card-actions">
        <button class="card-action review-action" data-action="review" data-id="${id}">✓ Review</button>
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
  const due = dueItems();
  const recent = [...items].sort((a, b) => String(b.date_added || "").localeCompare(String(a.date_added || ""))).slice(0, 4);
  const today = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" }).format(new Date());
  return `
    <section class="welcome-panel">
      <div class="welcome-copy">
        <div class="eyebrow">YOUR KNOWLEDGE, IN GOOD HANDS</div>
        <h1>A little review goes a long way.</h1>
        <p>Keep the ideas you learn close. Capture a concept, revisit it at the right moment, and watch it become second nature.</p>
        <div class="welcome-actions">
          <button class="button button-primary" data-action="add"><span class="plus">+</span> Capture a thought</button>
          <button class="button button-quiet" data-page="review">See what needs a review&nbsp; →</button>
        </div>
      </div>
      <div class="welcome-illustration" aria-hidden="true">✳</div>
    </section>
    <div class="metric-grid">
      <article class="metric-card"><div class="metric-top"><span>Concepts saved</span><span class="metric-icon">▤</span></div><div class="metric-value">${stats.total}</div><div class="metric-foot">Ideas in your personal library</div></article>
      <article class="metric-card"><div class="metric-top"><span>Review sessions</span><span class="metric-icon">↻</span></div><div class="metric-value">${stats.totalReviews}</div><div class="metric-foot">Every revisit adds to your memory</div></article>
      <article class="metric-card"><div class="metric-top"><span>Mastery progress</span><span class="metric-icon">↗</span></div><div class="metric-value">${stats.masteryRate}<span style="font-size:14px">%</span></div><div class="metric-foot">${stats.statusCounts.Mastered} concept${stats.statusCounts.Mastered === 1 ? "" : "s"} mastered so far</div></article>
      <article class="metric-card"><div class="metric-top"><span>Ready to review</span><span class="metric-icon">◷</span></div><div class="metric-value">${stats.dueCount}</div><div class="metric-foot">${stats.dueCount ? "A good moment to revisit a few ideas" : "You're all caught up for now"}</div></article>
    </div>
    <div class="dashboard-grid">
      <section class="panel">
        <div class="panel-header"><div><h2 class="panel-title">Recently captured</h2><div class="panel-subtitle">A few ideas from your library</div></div><button class="button-text" data-page="library">View library&nbsp; →</button></div>
        <div class="panel-body"><div class="recent-list">${recent.length ? recent.map((item) => `
          <div class="recent-item">
            <span class="note-icon">✳</span>
            <div class="recent-main"><div class="recent-title">${escapeHtml(item.title)}</div><div class="recent-meta">${escapeHtml(item.category || "General")} · ${escapeHtml(item.date_added || "Recently added")}</div></div>
            <span class="status-pill ${statusClass(item.status)}">${escapeHtml(item.status || "New")}</span>
          </div>`).join("") : `<div class="empty-state">Your library is ready for its first idea.</div>`}</div></div>
      </section>
      <section class="due-card">
        <div class="due-head"><div><h2>On your review list</h2><p>Short, timely reviews help your knowledge stick.</p></div><span class="due-count">${stats.dueCount}</span></div>
        <div class="due-preview">${due.length ? due.slice(0, 3).map((item) => `<div class="due-preview-item"><span class="due-bullet"></span><span>${escapeHtml(item.title)}</span></div>`).join("") : `<div class="empty-state">Nothing due right now. Nice work!</div>`}</div>
        ${due.length ? `<button class="button-text" data-page="review" style="margin-top:14px">Go to review queue&nbsp; →</button>` : ""}
      </section>
    </div>
    <div class="heading-date" style="margin-top:16px">${escapeHtml(today)}</div>`;
}

function libraryMarkup() {
  const categories = [...new Set(items.map((item) => item.category || "General"))].sort((a, b) => a.localeCompare(b));
  return `
    ${pageHeading("YOUR KNOWLEDGE BASE", "My library", "All your saved concepts, ready whenever you need them.", `<button class="button button-quiet" data-action="export-json">↓ Export library</button>`)}
    <div class="toolbar">
      <label class="search-box"><input class="search-input" id="library-search" type="search" placeholder="Search concepts, notes, categories..." aria-label="Search library"></label>
      <select class="select-input" id="category-filter" aria-label="Filter by category"><option value="all">All categories</option>${categories.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join("")}</select>
      <select class="select-input" id="difficulty-filter" aria-label="Filter by difficulty"><option value="all">Any difficulty</option><option>Easy</option><option>Medium</option><option>Hard</option></select>
      <select class="select-input" id="status-filter" aria-label="Filter by status"><option value="all">Any status</option><option>New</option><option>Learning</option><option>Mastered</option></select>
      <span class="results-label" id="results-label">${items.length} concept${items.length === 1 ? "" : "s"}</span>
    </div>
    <div class="library-grid" id="library-grid">${items.length ? items.map((item) => noteCard(item)).join("") : `<div class="panel empty-state" style="grid-column:1/-1">No notes yet. Add your first concept to get started.</div>`}</div>`;
}

function reviewMarkup() {
  const due = dueItems();
  return `
    ${pageHeading("SPACED PRACTICE", "Review queue", "Revisit the ideas that are ready for a little reinforcement.", `<span class="status-pill ${due.length ? "status-new" : "status-mastered"}">${due.length} due today</span>`)}
    ${due.length ? `<div class="review-grid">${due.map((item) => noteCard(item, true)).join("")}</div>` : `<section class="panel empty-state" style="padding:52px 20px"><div style="font-size:28px;margin-bottom:9px;color:#75a581">✓</div><strong style="color:#53635a">You're all caught up.</strong><div style="margin-top:6px">Add something new or come back when it's time for another review.</div></section>`}`;
}

function chartRow(label, count, total, fillClass = "") {
  const width = total ? Math.round((count / total) * 100) : 0;
  return `<div class="chart-row"><span>${label}</span><div class="chart-track"><div class="chart-fill ${fillClass}" style="width:${width}%"></div></div><span class="chart-count">${count}</span></div>`;
}

function analyticsMarkup() {
  const stats = statistics();
  const categories = Object.entries(stats.categories).sort((a, b) => b[1] - a[1]);
  return `
    ${pageHeading("YOUR LEARNING, AT A GLANCE", "Insights", "A simple picture of what you're learning and how far you've come.", `<button class="button button-quiet" data-action="export-report">↓ Export report</button>`)}
    <div class="metric-grid">
      <article class="metric-card"><div class="metric-top"><span>Total concepts</span><span class="metric-icon">▤</span></div><div class="metric-value">${stats.total}</div><div class="metric-foot">Across ${Object.keys(stats.categories).length} categor${Object.keys(stats.categories).length === 1 ? "y" : "ies"}</div></article>
      <article class="metric-card"><div class="metric-top"><span>Total reviews</span><span class="metric-icon">↻</span></div><div class="metric-value">${stats.totalReviews}</div><div class="metric-foot">Your repeated effort adds up</div></article>
      <article class="metric-card"><div class="metric-top"><span>Mastery rate</span><span class="metric-icon">↗</span></div><div class="metric-value">${stats.masteryRate}%</div><div class="metric-foot">Concepts marked as mastered</div></article>
      <article class="metric-card"><div class="metric-top"><span>Due for review</span><span class="metric-icon">◷</span></div><div class="metric-value">${stats.dueCount}</div><div class="metric-foot">Based on your review history</div></article>
    </div>
    <div class="analytics-grid">
      <section class="analytics-panel"><h2>Learning status</h2><p>How far along your concepts are</p>
        ${chartRow("Mastered", stats.statusCounts.Mastered, stats.total, "")}
        ${chartRow("Learning", stats.statusCounts.Learning, stats.total, "status-learning-fill")}
        ${chartRow("New", stats.statusCounts.New, stats.total, "status-new-fill")}
        <div class="insight-highlight">${stats.total ? `You've mastered ${stats.statusCounts.Mastered} of ${stats.total} concepts. Keep showing up for small reviews.` : "Add a concept to start building your learning picture."}</div>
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
    </div>`;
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
  pageContent.innerHTML = ({
    dashboard: dashboardMarkup,
    library: libraryMarkup,
    review: reviewMarkup,
    analytics: analyticsMarkup
  })[currentPage]();
  if (currentPage === "library") bindLibraryFilters();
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
      const matchesQuery = [item.title, item.content, item.category].some((value) => String(value || "").toLocaleLowerCase().includes(query));
      const matchesCategory = categoryFilter.value === "all" || item.category === categoryFilter.value;
      const matchesDifficulty = difficultyFilter.value === "all" || item.difficulty === difficultyFilter.value;
      const matchesStatus = statusFilter.value === "all" || item.status === statusFilter.value;
      return matchesQuery && matchesCategory && matchesDifficulty && matchesStatus;
    });
    document.querySelector("#library-grid").innerHTML = visible.length
      ? visible.map((item) => noteCard(item)).join("")
      : `<div class="panel empty-state" style="grid-column:1/-1">No concepts match those filters.</div>`;
    document.querySelector("#results-label").textContent = `${visible.length} concept${visible.length === 1 ? "" : "s"}`;
  };
  [search, categoryFilter, difficultyFilter, statusFilter].forEach((element) => {
    element.addEventListener(element === search ? "input" : "change", update);
  });
}

function modalFrame(title, subtitle, body, wide = false) {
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
}

function openItemForm(item = null) {
  const editing = item !== null;
  const title = editing ? "Edit this concept" : "Capture a new concept";
  const subtitle = editing ? "Update your note and its learning details." : "Save an idea you want to remember.";
  modalFrame(title, subtitle, `
    <form id="item-form">
      <div class="form-grid">
        <div class="form-field full"><label for="item-title">Concept title</label><input class="form-control" id="item-title" name="title" maxlength="120" required value="${escapeHtml(item?.title || "")}" placeholder="e.g. The water cycle"></div>
        <div class="form-field full"><label for="item-content">Notes / definition</label><textarea class="form-control" id="item-content" name="content" maxlength="5000" required placeholder="Write the idea in your own words...">${escapeHtml(item?.content || "")}</textarea><span class="form-hint">A short explanation is easier to revisit.</span></div>
        <div class="form-field"><label for="item-category">Category</label><input class="form-control" id="item-category" name="category" maxlength="50" value="${escapeHtml(item?.category || "")}" placeholder="e.g. Science"></div>
        <div class="form-field"><label for="item-difficulty">Difficulty</label><select class="form-control" id="item-difficulty" name="difficulty"><option${(item?.difficulty || "Medium") === "Easy" ? " selected" : ""}>Easy</option><option${(item?.difficulty || "Medium") === "Medium" ? " selected" : ""}>Medium</option><option${(item?.difficulty || "Medium") === "Hard" ? " selected" : ""}>Hard</option></select></div>
        ${editing ? `<div class="form-field"><label for="item-status">Learning status</label><select class="form-control" id="item-status" name="status"><option${item.status === "New" ? " selected" : ""}>New</option><option${item.status === "Learning" ? " selected" : ""}>Learning</option><option${item.status === "Mastered" ? " selected" : ""}>Mastered</option></select></div>` : ""}
      </div>
      <div class="modal-actions"><span></span><div class="modal-actions-right"><button class="button button-quiet" type="button" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">${editing ? "Save changes" : "Save concept"}</button></div></div>
    </form>`, true);
  document.querySelector("#item-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const titleValue = String(formData.get("title") || "").trim();
    const contentValue = String(formData.get("content") || "").trim();
    if (!titleValue || !contentValue) {
      showToast("Add both a title and some notes before saving.", true);
      return;
    }
    const category = String(formData.get("category") || "").trim() || "General";
    const difficulty = String(formData.get("difficulty") || "Medium");
    let updatedItems;
    if (editing) {
      updatedItems = items.map((candidate) => candidate.id === item.id ? {
        ...candidate,
        title: titleValue,
        content: contentValue,
        category: category[0].toLocaleUpperCase() + category.slice(1),
        difficulty,
        status: String(formData.get("status") || item.status)
      } : candidate);
    } else {
      const nextId = items.reduce((largest, candidate) => Math.max(largest, Number(candidate.id) || 0), 0) + 1;
      updatedItems = [...items, {
        id: nextId,
        title: titleValue,
        content: contentValue,
        category: category[0].toLocaleUpperCase() + category.slice(1),
        difficulty,
        date_added: dateStamp(),
        last_reviewed: "Never",
        review_count: 0,
        status: "New"
      }];
    }
    const saved = saveItems(updatedItems, editing ? "Your changes are saved." : "Concept added to your library.");
    if (saved) closeModal();
  });
}

function openDetail(item) {
  modalFrame(escapeHtml(item.title || "Untitled"), escapeHtml(item.category || "General"), `
    <div class="detail-content">${escapeHtml(item.content || "")}</div>
    <div class="detail-meta"><span><strong>Difficulty</strong> · ${escapeHtml(item.difficulty || "Medium")}</span><span><strong>Status</strong> · ${escapeHtml(item.status || "New")}</span><span><strong>Reviews</strong> · ${Number(item.review_count) || 0}</span><span><strong>Added</strong> · ${escapeHtml(item.date_added || "Unknown")}</span><span>${escapeHtml(relativeDate(item.last_reviewed))}</span></div>
    <div class="detail-actions"><button class="button button-primary button-small" data-action="review" data-id="${Number(item.id)}">✓ Mark reviewed</button><button class="button button-quiet button-small" data-action="edit" data-id="${Number(item.id)}">Edit note</button></div>`);
}

function openReview(item) {
  modalFrame("Log a review", `Take a moment with “${escapeHtml(item.title)}”.`, `
    <div class="detail-content">${escapeHtml(item.content || "")}</div>
    <form id="review-form">
      <div class="form-field"><label for="review-status">Learning status</label><select class="form-control" id="review-status" name="status"><option value="keep">Keep current (${escapeHtml(item.status || "New")})</option><option value="Learning">Learning</option><option value="Mastered">Mastered</option></select></div>
      <div class="modal-actions"><span></span><div class="modal-actions-right"><button class="button button-quiet" type="button" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Save review</button></div></div>
    </form>`, true);
  document.querySelector("#review-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const selectedStatus = new FormData(event.currentTarget).get("status");
    const nextItems = items.map((candidate) => {
      if (candidate.id !== item.id) return candidate;
      let nextStatus = selectedStatus === "keep" ? candidate.status : selectedStatus;
      const reviewCount = (Number(candidate.review_count) || 0) + 1;
      if (selectedStatus === "keep" && nextStatus === "New") nextStatus = "Learning";
      else if (selectedStatus === "keep" && nextStatus === "Learning" && reviewCount >= 4) nextStatus = "Mastered";
      return { ...candidate, review_count: reviewCount, last_reviewed: dateStamp(), status: nextStatus };
    });
    if (saveItems(nextItems, "Review logged. Nice work showing up.")) closeModal();
  });
}

function confirmDelete(item) {
  modalFrame("Delete this concept?", "This removes the note from your library.", `
    <div class="detail-content"><strong>${escapeHtml(item.title)}</strong><br>${escapeHtml(item.content || "")}</div>
    <div class="modal-actions"><span></span><div class="modal-actions-right"><button class="button button-quiet" data-action="close-modal">Keep it</button><button class="button button-danger" data-action="confirm-delete" data-id="${Number(item.id)}">Delete note</button></div></div>`);
}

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
  const recentItems = [...items].sort((a, b) => String(b.date_added || "").localeCompare(String(a.date_added || ""))).slice(0, 5);
  const recentLines = recentItems.map((item) => `  - #${item.id} ${item.title} (${item.category}) · Added ${item.date_added}`).join("\n") || "  - No concepts saved";
  const report = [
    "LEARNLYT KNOWLEDGE RETENTION REPORT",
    `Generated: ${dateStamp()}`,
    "",
    `Total concepts: ${stats.total}`,
    `Total reviews: ${stats.totalReviews}`,
    `Mastery rate: ${stats.masteryRate}%`,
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

function importJson(file) {
  const reader = new FileReader();
  reader.addEventListener("error", () => showToast("Couldn't read the selected JSON file.", true), { once: true });
  reader.addEventListener("load", () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!Array.isArray(parsed)) throw new Error("Expected a JSON array of learning concepts.");
      const ids = new Set();
      const validated = parsed.map((item, index) => {
        if (!item || typeof item !== "object" || !String(item.title || "").trim() || !String(item.content || "").trim()) {
          throw new Error(`Concept ${index + 1} needs a title and notes.`);
        }
        let id = Number(item.id);
        if (!Number.isInteger(id) || id < 1 || ids.has(id)) {
          id = Math.max(0, ...ids) + 1;
        }
        ids.add(id);
        return {
          id,
          title: String(item.title).trim(),
          content: String(item.content).trim(),
          category: String(item.category || "General"),
          difficulty: ["Easy", "Medium", "Hard"].includes(item.difficulty) ? item.difficulty : "Medium",
          date_added: String(item.date_added || dateStamp()),
          last_reviewed: String(item.last_reviewed || "Never"),
          review_count: Math.max(0, Number(item.review_count) || 0),
          status: ["New", "Learning", "Mastered"].includes(item.status) ? item.status : "New"
        };
      });
      if (saveItems(validated, `${validated.length} concept${validated.length === 1 ? "" : "s"} imported.`)) navigate(currentPage);
    } catch (error) {
      showToast(`Import failed: ${error.message}`, true);
    }
  }, { once: true });
  reader.readAsText(file);
}

document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action], [data-page]");
  if (!target) return;
  if (target.dataset.page) {
    event.preventDefault();
    navigate(target.dataset.page);
    return;
  }
  const action = target.dataset.action;
  const id = Number(target.dataset.id);
  const item = items.find((candidate) => Number(candidate.id) === id);
  if (action === "add") openItemForm();
  else if (action === "view" && item) openDetail(item);
  else if (action === "edit" && item) { closeModal(); openItemForm(item); }
  else if (action === "review" && item) { closeModal(); openReview(item); }
  else if (action === "delete" && item) confirmDelete(item);
  else if (action === "confirm-delete" && item) {
    if (saveItems(items.filter((candidate) => Number(candidate.id) !== id), "Concept deleted.")) closeModal();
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
  if (event.key === "Escape") closeModal();
});

items = loadItems();
render();
