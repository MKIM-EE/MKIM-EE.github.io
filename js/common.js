/**
 * common.js
 * Mobile menu and small helpers for the CV page.
 * The header and footer are pre-rendered into the HTML by scripts/build.py,
 * so the site stays navigable without JavaScript.
 */

function initSite() {
    _initMenu();
}

function _initMenu() {
    const btn = document.getElementById('menu-btn');
    const nav = document.getElementById('nav-list');
    if (!btn || !nav) return;
    btn.addEventListener('click', () => {
        const open = nav.classList.toggle('open');
        btn.setAttribute('aria-expanded', String(open));
    });
}

/** Utility: escape text before putting it into an innerHTML template */
function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));
}

/** Utility: allow only http(s) and mailto URLs; anything else becomes '#' */
function safeUrl(url) {
    const s = String(url ?? '').trim();
    return /^(https?:\/\/|mailto:)/i.test(s) ? escapeHtml(s) : '#';
}

/** Utility: escape an authors string and bold the highlighted author name */
function highlightAuthor(authors, highlight) {
    const safe = escapeHtml(authors);
    if (!highlight) return safe;
    const name = escapeHtml(highlight);
    return safe.replace(name, `<strong>${name}</strong>`);
}

/** Utility: render badge HTML from array of badge class names */
function renderBadges(badges) {
    if (!badges || badges.length === 0) return '';
    return badges.map(b => {
        const cls = String(b).replace(/[^a-z0-9_-]/gi, '');
        const label = cls.charAt(0).toUpperCase() + cls.slice(1);
        return `<span class="badge ${cls}">${escapeHtml(label)}</span>`;
    }).join('');
}
