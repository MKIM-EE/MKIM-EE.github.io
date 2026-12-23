/**
 * common.js
 * Mobile menu, list filter, BibTeX copy, and small helpers for the CV page.
 * The header and footer are pre-rendered into the HTML by scripts/build.py,
 * so the site stays navigable without JavaScript.
 */

function initSite() {
    _initHeader();
    _initMenu();
    _initFilter();
    _initBib();
    _initViewer();
}

/** Home only: the header is clear over the banner and turns white after scrolling */
function _initHeader() {
    const header = document.querySelector('.home .site-header');
    if (!header) return;
    const set = () => header.classList.toggle('solid', window.scrollY > 24);
    window.addEventListener('scroll', set, { passive: true });
    set();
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

/** Search box and type buttons on Publications and News */
function _initFilter() {
    const bar = document.querySelector('.filter');
    if (!bar) return;
    const input = bar.querySelector('input'), chips = [...bar.querySelectorAll('button')], none = bar.querySelector('.none');
    const items = [...document.querySelectorAll('.item[data-k]')].map(el => [el, el.textContent.toLowerCase()]);
    let kind = '';
    const apply = () => {
        const q = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        let n = 0;
        for (const [el, text] of items) {
            const ok = (!kind || el.dataset.k === kind) && q.every(w => text.includes(w));
            el.hidden = !ok;
            if (ok) n++;
        }
        document.querySelectorAll('.group, .pub-section').forEach(g => { g.hidden = !g.querySelector('.item:not([hidden])'); });
        none.hidden = n > 0;
    };
    input.addEventListener('input', apply);
    chips.forEach(b => b.addEventListener('click', () => {
        kind = b.dataset.f;
        chips.forEach(c => c.setAttribute('aria-pressed', String(c === b)));
        apply();
    }));
    bar.hidden = false;
}

function _initBib() {
    document.querySelectorAll('.bib').forEach(b => {
        b.hidden = false;
        b.addEventListener('click', async () => {
            try { await navigator.clipboard.writeText(b.dataset.bib); b.textContent = 'Copied'; }
            catch (e) { b.textContent = 'Copy failed'; }
            setTimeout(() => { b.textContent = 'Copy BibTeX'; }, 1600);
        });
    });
}

/** Certificates and first pages open in a dialog on the same page; Esc, Close or a click outside closes it */
function _initViewer() {
    const links = document.querySelectorAll('a[data-view]');
    if (!links.length || !window.HTMLDialogElement) return;
    const box = document.createElement('dialog'), img = document.createElement('img'), close = document.createElement('button');
    box.className = 'viewer';
    close.type = 'button';
    close.textContent = 'Close';
    box.append(close, img);
    document.body.append(box);
    links.forEach(a => a.addEventListener('click', e => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        img.src = a.href;
        img.alt = a.dataset.view;
        box.setAttribute('aria-label', a.dataset.view);
        box.showModal();
    }));
    box.addEventListener('click', e => { if (e.target !== img) box.close(); });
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
