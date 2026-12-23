#!/usr/bin/env python3
"""Generate the static site from data/*.json (standard library only).

Usage (from repo root):  python scripts/build.py
Re-run this whenever data/*.json changes, then commit the regenerated HTML.

Generated files:
    index.html, research/index.html, publications/index.html, ip/index.html, news/index.html, 404.html, sitemap.xml
    journals/index.html, conferences/index.html  (redirects to /publications/)
Partly generated:
    cv/index.html   (header, footer and both CV bodies between <!--BUILD:...--> markers;
                     the page's own CSS/JS is hand-written and only toggles Domestic/International)
"""
import json
import re
import sys
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://mkim-ee.github.io"
SITE_NAME = "Minseung Kim"

NAV = [  # (label, path, key)
    ("About", "", "about"),
    ("Research", "research/", "research"),
    ("Publications", "publications/", "publications"),
    ("IP", "ip/", "ip"),
    ("News", "news/", "news"),
    ("CV", "cv/", "cv"),
]

MENU = ('<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
        'stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>')


def load(name):
    with open(ROOT / "data" / name, encoding="utf-8") as f:
        return json.load(f)


def esc(s):
    return escape(str(s), quote=True)


def write(rel, text):
    p = ROOT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding="utf-8", newline="\n")
    print("built", rel)


def highlight(authors, name):
    out = esc(authors)
    if name:
        out = out.replace(esc(name), f"<strong>{esc(name)}</strong>", 1)
    return out


# ---------- shared shell ----------
def head(title, desc, path, prefix, extra=""):
    url = f"{SITE}/{path}"
    return f"""<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}" />
<meta name="author" content="{SITE_NAME}" />
<link rel="canonical" href="{url}" />
<meta property="og:site_name" content="{SITE_NAME}" />
<meta property="og:type" content="website" />
<meta property="og:url" content="{url}" />
<meta property="og:title" content="{esc(title)}" />
<meta property="og:description" content="{esc(desc)}" />
<meta property="og:image" content="{SITE}/assets/images/og.jpg" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="{esc(title)}" />
<meta name="twitter:description" content="{esc(desc)}" />
<meta name="twitter:image" content="{SITE}/assets/images/og.jpg" />
<link rel="icon" href="{prefix}assets/favicon.svg" type="image/svg+xml" />
<link rel="stylesheet" href="{prefix}styles.css" />
{extra}</head>"""


def header(active, prefix):
    items = "".join(
        f'<li><a href="{(prefix + path) or "./"}"' + (' aria-current="page"' if key == active else "") + f">{label}</a></li>"
        for label, path, key in NAV
    )
    return f"""<a class="skip" href="#main">Skip to content</a>
<header class="site-header"><div class="wrap">
<a class="brand" href="{prefix or './'}">{SITE_NAME}</a>
<div class="nav-right">
<nav aria-label="Main"><ul class="nav" id="nav-list">{items}</ul></nav>
<button class="menu-btn" id="menu-btn" type="button" aria-label="Menu" aria-expanded="false" aria-controls="nav-list">{MENU}</button>
</div>
</div></header>"""


def footer():
    return f'<footer class="site-footer"><div class="wrap">&copy; {SITE_NAME}</div></footer>'


def scripts(prefix, extra=()):
    more = "".join(f'\n<script src="{prefix}js/{e[0]}"{e[1]}></script>' for e in extra)
    return f'<script src="{prefix}js/common.js"></script>\n<script>initSite();</script>{more}'


def page(title, desc, path, active, body, head_extra="", hero="", js=()):
    prefix = "../" * path.count("/")
    return f"""<!DOCTYPE html>
<html lang="en">
{head(title, desc, path, prefix, head_extra)}
<body{' class="home"' if hero else ''}>
{header(active, prefix)}
{hero}<main id="main" class="wrap">
{body}
</main>
{footer()}
{scripts(prefix, js)}
</body>
</html>
"""


# ---------- renderers ----------
def item(title, url, authors_html, meta_html, attrs="", extra=""):
    t = (f'<a class="t" href="{esc(url)}" target="_blank" rel="noopener noreferrer">{esc(title)}</a>'
         if url else f'<div class="t">{esc(title)}</div>')
    a = f'<div class="a">{authors_html}</div>' if authors_html else ""
    return f'<div class="item"{attrs}>{t}{a}<div class="m">{meta_html}</div>{extra}</div>'


BIB_KEYS = {}  # key -> times used, so every BibTeX key on the page is unique


def bibtex(it, journal):
    """BibTeX entry built only from the fields in data/*.json."""
    names = [n.strip() for n in re.split(r",\s*and\s+|\s+and\s+|\s*&\s*|,", it["authors"]) if n.strip()]
    y, m = re.findall(r"\d+", it["date"])[:2]
    last = names[0].split()[-1].lower() if names[0].isascii() else "kim" if names[0].startswith("김") else "ref"
    word = next((w.lower() for w in re.findall(r"[A-Za-z]{4,}", it["title"])), "paper")
    doi = re.search(r"doi\.org/(.+)$", it.get("url") or "")
    key = f"{last}{y}{word}"
    BIB_KEYS[key] = BIB_KEYS.get(key, 0) + 1
    if BIB_KEYS[key] > 1:
        key += chr(96 + BIB_KEYS[key])
    rows = [("title", "{" + it["title"] + "}"), ("author", " and ".join(names)),
            ("journal" if journal else "booktitle", it["venue"].replace("&", r"\&")), ("year", y), ("month", str(int(m)))]
    if doi:
        rows.append(("doi", doi.group(1)))
    return ("@article{" if journal else "@inproceedings{") + f"{key},\n" + ",\n".join(f"  {k} = {{{v}}}" for k, v in rows) + "\n}"


LICENSES = {"CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
            "CC BY-NC-ND 4.0": "https://creativecommons.org/licenses/by-nc-nd/4.0/"}


def picture(img, alt, note=""):
    """Thumbnail that opens in the page's viewer (js/common.js); without JavaScript it is a plain link."""
    if not img:
        return ""
    if not (ROOT / img).is_file():
        sys.exit(f"image not found: {img}")
    return (f'<div class="cert"><a href="../{esc(img)}" data-view="{esc(alt)}"><img src="../{esc(img)}" alt="{esc(alt)}" width="900" height="1240" loading="lazy"></a>{note}</div>')


def first_page(it):
    """First page of a paper with its license or copyright line, which is required next to "image"."""
    if not it.get("image"):
        return ""
    lic = it.get("license")
    if not lic:
        sys.exit(f'journals.json: "{it["title"]}" has an image but no license')
    note = (f'<a class="lic" href="{LICENSES[lic]}" target="_blank" rel="noopener noreferrer">{lic}</a>' if lic in LICENSES
            else f'<span class="lic">{esc(lic)}</span>')
    return picture(it["image"], f'First page: {it["title"]}', note)


def award_picture(a):
    return picture(a.get("image"), f'{a["award"]}: {a["paper"]}', '<span class="lic">Award</span>') if a else ""


def pub_group(label, items, journal, awards=None):
    rows = "\n".join(
        item(it["title"], it.get("url"), highlight(it["authors"], it.get("highlight")),
             f'<em>{esc(it["venue"])}</em>, {esc(it["date"])}', f' data-k="{label.lower()}"',
             f'<button class="bib" type="button" hidden data-bib="{esc(bibtex(it, journal))}">Copy BibTeX</button>{first_page(it)}{award_picture((awards or {}).get(it["title"]))}')
        for it in items
    )
    return f'<div class="group"><h3>{label}</h3>\n<div class="list">\n{rows}\n</div></div>'


def filter_bar(options, placeholder):
    """Filled in by js/common.js; stays hidden without JavaScript."""
    b = "".join(f'<button type="button" data-f="{k}" aria-pressed="{"true" if i == 0 else "false"}">{esc(l)}</button>'
                for i, (k, l) in enumerate(options))
    return (f'<div class="filter" hidden><input type="search" placeholder="{esc(placeholder)}" aria-label="{esc(placeholder)}">'
            f'<div class="chips" role="group" aria-label="Filter">{b}</div><p class="none" role="status" hidden>No matching entries.</p></div>')


def patent_list(items):
    rows = "\n".join(
        item(it["title"], None, highlight(it["authors"], it.get("highlight")),
             f'Patent No. {esc(it["number"])}, {esc(it["date"])}',
             extra=picture(it.get("image"), f'Certificate: {it["title"]}'))
        for it in items
    )
    return f'<div class="list">\n{rows}\n</div>'


def software_list(items):
    rows = "\n".join(
        item(it["title"], None, f'Developer: {highlight(it["authors"], it.get("highlight"))}',
             f'Registration No. {esc(it["number"])}, {esc(it["date"])}<br>Copyright holder: {esc(it["holder"])}',
             extra=picture(it.get("image"), f'Certificate: {it["title"]}'))
        for it in items
    )
    return f'<div class="list">\n{rows}\n</div>'


def badges(bs):
    return "".join(f'<span class="badge {esc(b)}">{esc(b.capitalize())}</span>' for b in (bs or []))


def group_by_role(services):
    order, groups = [], {}
    for s in services:
        if s["role"] not in groups:
            groups[s["role"]] = []
            order.append(s["role"])
        groups[s["role"]].append(s["journal"])
    return [(r, groups[r]) for r in order]


# ---------- pages ----------
def area_tiles(res):
    return "\n".join(
        f'<a href="research/#{esc(p["figure"])}"><img src="assets/images/{esc(p["figure"])}.webp" width="1200" height="750" alt="" loading="lazy">'
        f'<b>{esc(p["area"])}</b></a>' for p in res["current"] + [e for e in res["earlier"] if e.get("figure")])


def build_home(prof, sc, res):
    links = "".join(
        f'<a class="u" href="{esc(l["url"])}" target="_blank" rel="noopener noreferrer">{esc(l["label"])}</a>'
        for l in prof["links"])
    stats = (f'<a class="stats" href="{esc(sc["url"])}" target="_blank" rel="noopener noreferrer" title="Google Scholar">'
             + "".join(f'<span>{l}<b>{sc[k]}</b></span>' for l, k in
                       (("Citations", "citations"), ("h-index", "h_index"), ("i10-index", "i10_index"))) + "</a>")
    blades = (ROOT / "scripts" / "hero_blades.svg").read_text(encoding="utf-8")
    hero = f"""<section class="hero"><div class="scene dawn"><div class="stage">
<img src="assets/images/dawn.webp" width="2400" height="1125" alt="Illustration of an offshore wind farm at dawn" fetchpriority="high">{blades}<canvas aria-hidden="true"></canvas></div>
<button class="pause" type="button" hidden>Pause</button></div>
<div class="over"><h1 class="name">{esc(prof["name"])}<span lang="ko">{esc(prof.get("name_ko", ""))}</span></h1>
<p class="lede">{esc(prof["title"])}, {esc(prof["affiliation"])}</p></div></section>
"""

    edu = "\n".join(
        f'<div class="item"><div class="date">{esc(e["period"])}</div><div class="t">{esc(e["degree"])}</div>'
        f'<div class="m">{esc(e["institution"])}</div></div>' for e in prof["education"])
    exp = "\n".join(
        f'<div class="item"><div class="date">{esc(e["period"])}</div><div class="t">{esc(e["title"])}</div>'
        f'<div class="m">{esc(e["company"])}</div></div>' for e in prof["experiences"])
    svc = "\n".join(
        f'<div class="item"><div class="t">{esc(role)}</div><div class="m">{"<br>".join(esc(j) for j in js)}</div></div>'
        for role, js in group_by_role(prof["academic_service"]))
    acts = prof["academic_activities"]
    act_rows = "\n".join(
        f'<div class="item"><div class="date">{esc(a["date"])}</div>'
        f'<div class="t" style="font-weight:500">{esc(a["description"])}{badges(a.get("badges"))}</div></div>'
        for a in acts)

    body = f"""<div class="about"><aside class="side"><img class="photo" src="assets/images/mkim.webp" alt="{esc(prof["name"])}" width="480" height="600">
<p class="contact"><a class="u" href="mailto:{esc(prof["email"])}">{esc(prof["email"])}</a>{links}</p>
{stats}</aside>
<div class="facts">
<section class="row"><h2>Education</h2><div>
{edu}
</div></section>

<section class="row"><h2>Experience</h2><div>
{exp}
</div></section>

<section class="row"><h2>Academic service</h2><div>
{svc}
</div></section>

<section class="row"><h2>Academic activities</h2><div>
<details class="fold"><summary>Show all ({len(acts)})</summary>
{act_rows}
</details>
</div></section>
</div></div>

<section class="areas"><h2>Research fields</h2><div class="tiles">
{area_tiles(res)}
</div></section>"""

    person = {
        "@context": "https://schema.org", "@type": "Person",
        "name": prof["name"], "alternateName": prof.get("name_ko", ""),
        "url": SITE + "/", "image": f"{SITE}/assets/images/mkim.jpg",
        "jobTitle": prof["title"],
        "affiliation": {"@type": "EducationalOrganization", "name": "Hanyang University"},
        "alumniOf": {"@type": "EducationalOrganization", "name": "Mokpo National University"},
        "sameAs": [l["url"] for l in prof["links"]],
    }
    website = {"@context": "https://schema.org", "@type": "WebSite", "name": SITE_NAME, "url": SITE + "/"}
    extra = (
        '<meta name="google-site-verification" content="sRgjNLDHheXbSUSB7c0K1u9wpx0MR1Ol-vNgeJfeJDY" />\n'
        '<meta name="keywords" content="김민승, 한양대학교, 전력전자, 고주파 변압기, 유한요소법, 박사과정, Minseung Kim, '
        'Hanyang University, Power Electronics, Finite Element Method, Machine Learning, Ph.D. Student" />\n'
        f'<script type="application/ld+json">{json.dumps(website, ensure_ascii=False)}</script>\n'
        f'<script type="application/ld+json">{json.dumps(person, ensure_ascii=False)}</script>\n'
    )
    write("index.html", page(
        "Minseung Kim | Ph.D. Student @ Hanyang Univ.",
        "김민승 (Minseung Kim) | 한양대학교 전자공학부 박사과정. Ph.D. Student at Hanyang University "
        "specializing in Power Electronics, High-Frequency Transformer, and Machine Learning.",
        "", "about", body, extra, hero, (("scene.js", ""), ("hero.js", ""))))


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


FIGURES = {  # figure key: (alt text, caption, live canvas)
    "space": ("Loss against volume for thousands of transformer designs, with six optimal cores drawn to scale",
              "Each dot is one design of a generic 5 kW transformer. The dark curve is the best trade-off between loss and volume, and six optimal cores are drawn to scale.", False),
    "flux": ("Flux density, flux lines and finite element mesh in a planar transformer cross-section",
             "Finite element solution of a generic planar transformer with eight copper layers. Move the pointer over the figure to read the flux density.", True),
    "focus": ("Relief of a focused magnetic field above a coil array",
              "Magnetic field above a generic 6 by 6 coil array. Move the pointer over the figure and the coil currents are recalculated to follow it.", True),
    "solar": ("Illustration of a photovoltaic plant and its transmission line", "", False),
}


def related(keys, pubs):
    """Papers named by a title fragment in research.json; stops the build when a fragment matches nothing."""
    out = []
    for k in keys:
        hit = [p for p in pubs if k in p["title"]]
        if not hit:
            sys.exit(f'research.json: no paper title contains "{k}"')
        out.append(hit[0])
    return out


def project(p, pubs):
    alt, cap, live = FIGURES[p["figure"]]
    img = f'<img src="../assets/images/{p["figure"]}.webp" width="1200" height="750" alt="{esc(alt)}" loading="lazy">'
    if live:
        img = (f'<div class="scene {p["figure"]}">{img}<canvas aria-hidden="true"></canvas><output class="probe" hidden></output>'
               '<button class="pause" type="button" hidden>Pause</button></div>')
    cap = f"<figcaption>{esc(cap)}</figcaption>" if cap else ""
    desc = f'<p class="d">{esc(p["description"])}</p>' if p.get("description") else ""
    papers = "\n".join(item(x["title"], x.get("url"), "", f'<em>{esc(x["venue"])}</em>, {esc(x["date"])}') for x in related(p["papers"], pubs))
    return (f'<article class="proj" id="{p["figure"]}"><figure>{img}{cap}</figure><div><p class="area">{esc(p["area"])}</p>'
            f'<h2>{esc(p["title"])}</h2>{desc}<div class="list">{papers}</div></div></article>')


PROJECT_GROUPS = (("national", "National and public R&D"), ("industry", "Industry"), ("training", "Training programs"))


def project_rows(items):
    return "\n".join(
        f'<div class="item pj"><div class="date">{esc(p["period"])}</div><div><div class="t">{esc(p["title"])}</div>'
        + (f'<div class="m">{esc(p["agency"])}</div>' if p.get("agency") else "") + "</div></div>" for p in items)


def build_research(res, prof, jr, conf, pj):
    for e in res["earlier"]:  # fail loudly on a typo in role
        if e["role"] not in ("core", "supporting"):
            sys.exit(f'research.json: unknown role in "{e["title"]}"')
    pubs = jr["sci"] + jr["kci"] + conf["international"] + conf["domestic"]
    pictured = [e for e in res["earlier"] if e.get("figure")]
    cards = "\n".join(project(p, pubs) for p in res["current"] + pictured)
    older = "\n".join(
        f'<div class="item"><div class="t">{esc(e["title"])}'
        f'<span class="badge{" award" if e["role"] == "core" else ""}">{"Core" if e["role"] == "core" else "Supporting"}</span></div></div>'
        for e in res["earlier"] if e not in pictured)
    tags = "".join(f"<li>{esc(k)}</li>" for k in prof["research_interests"])
    total = sum(len(pj[k]) for k, _ in PROJECT_GROUPS)
    funded = "\n".join(f'<section class="row"><h3>{esc(label)} <span class="count">{len(pj[k])}</span></h3><div>\n{project_rows(pj[k])}\n</div></section>'
                       for k, label in PROJECT_GROUPS)
    body = f"""<section class="page-head"><h1 class="title">Research</h1>
<nav class="subnav" aria-label="Sections"><a href="#fields">Research fields</a><a href="#projects">Projects</a></nav>
<ul class="tags" aria-label="Research interests">{tags}</ul></section>
<h2 class="part" id="fields">Research fields</h2>
<div class="projects">
{cards}
</div>
<section class="row"><h2>Earlier work</h2><div>
{older}
</div></section>
<h2 class="part" id="projects">Projects <span class="count">{total}</span></h2>
{funded}"""
    write("research/index.html", page(
        "Research | Kim, Minseung",
        "Research of Minseung Kim: machine learning-based optimal design of high-frequency transformers and magnetic components.",
        "research/", "research", body,
        js=(("scene.js", ""), ("flux.js", ' data-base="../assets/figures/"'), ("field.js", ""), ("focus.js", ""))))


def build_news(prof, jr, pat):
    """Awards, patents, software, journal papers and attended conferences in one dated list.
    Conferences are one line per event (academic_activities); their papers are on Publications."""
    def ym(d):
        n = [int(x) for x in re.findall(r"\d+", d)]
        return n[0], n[1]
    rows = [(ym(p["date"]), "paper", kind, p["title"], p.get("url"), p["venue"], first_page(p))
            for kind, ps in (("Journal paper", jr["sci"] + jr["kci"]),) for p in ps]
    for a in prof["awards"]:
        sub = " / ".join(x for x in (a.get("paper"), a["event"]) if x) if a.get("award") else ""
        rows.append((ym(a["date"]), "award", "Award", a.get("award") or a["event"], None, sub,
                     picture(a.get("image"), f'Certificate: {a.get("award") or a["event"]}, {a["event"]}')))
    for a in prof["academic_activities"]:
        name, _, place = a["description"].partition(", ")
        form = ", ".join(b.capitalize() for b in a.get("badges") or [] if b != "award")  # awards have their own line
        rows.append((ym(a["date"]), "conference", "Conference", name, None, " / ".join(x for x in (place, form) if x), ""))
    rows += [(ym(p["date"]), "ip", kind, p["title"], None, f'No. {p["number"]}', picture(p.get("image"), f'Certificate: {p["title"]}'))
             for kind, ps in (("Patent registered", pat["registration"]), ("Patent applied", pat["application"]), ("Software registered", pat["software"])) for p in ps]
    order = {"award": 0, "ip": 1, "paper": 2, "conference": 3}
    rows.sort(key=lambda r: (-r[0][0], -r[0][1], order[r[1]]))
    years = {}
    for (y, m), k, kind, title, url, sub, pic in rows:
        t = (f'<a class="t" href="{esc(url)}" target="_blank" rel="noopener noreferrer">{esc(title)}</a>' if url else f'<div class="t">{esc(title)}</div>')
        meta = f'<div class="m">{esc(sub)}</div>' if sub else ""
        years.setdefault(y, []).append(f'<div class="item news {k}" data-k="{k}"><div class="date">{y}.{m:02d}</div><div><div class="kind">{kind}</div>{t}{meta}</div>{pic}</div>')
    body = f"""<section class="page-head"><h1 class="title">News</h1>
{filter_bar((("", "All"), ("award", "Awards"), ("ip", "IP"), ("paper", "Journals"), ("conference", "Conferences")), "Search news")}</section>
""" + "\n".join(f'<section class="row group"><h2>{y}</h2><div>\n' + "\n".join(v) + "\n</div></section>" for y, v in years.items())
    write("news/index.html", page("News | Kim, Minseung", "Awards, patents, registered software, journal papers and conferences of Minseung Kim.", "news/", "news", body))


def build_publications(jr, conf, prof):
    awards = {a["paper"]: a for a in prof["awards"] if a.get("paper")}
    unknown = set(awards) - {p["title"] for p in conf["international"] + conf["domestic"]}
    if unknown:
        sys.exit(f"profile.json: award paper not in conferences.json: {unknown}")
    nj, nc = len(jr["sci"]) + len(jr["kci"]), len(conf["international"]) + len(conf["domestic"])
    body = f"""<section class="page-head"><h1 class="title">Publications</h1>
{filter_bar((("", "All"), ("sci", "SCI"), ("kci", "KCI"), ("international", "International"), ("domestic", "Domestic")), "Search title, author or venue")}
</section>

<section class="pub-section" id="journals">
<h2>Journals <span class="count">{nj}</span></h2>
{pub_group("SCI", jr["sci"], True)}
{pub_group("KCI", jr["kci"], True)}
</section>

<section class="pub-section" id="conferences">
<h2>Conferences <span class="count">{nc}</span></h2>
{pub_group("International", conf["international"], False, awards)}
{pub_group("Domestic", conf["domestic"], False, awards)}
</section>"""
    write("publications/index.html", page(
        "Publications | Kim, Minseung",
        "Journal papers and conference papers by Minseung Kim.",
        "publications/", "publications", body))


def build_ip(pat):
    nr, na, ns = len(pat["registration"]), len(pat["application"]), len(pat["software"])
    body = f"""<section class="page-head"><h1 class="title">Intellectual Property</h1>
<nav class="subnav" aria-label="Sections"><a href="#registered">Registered</a><a href="#applied">Applied</a><a href="#software">Software</a></nav>
</section>

<section class="pub-section" id="registered">
<h2>Registered patents <span class="count">{nr}</span></h2>
{patent_list(pat["registration"])}
</section>

<section class="pub-section" id="applied">
<h2>Patent applications <span class="count">{na}</span></h2>
{patent_list(pat["application"])}
</section>

<section class="pub-section" id="software">
<h2>Registered software <span class="count">{ns}</span></h2>
{software_list(pat["software"])}
</section>"""
    write("ip/index.html", page(
        "Intellectual Property | Kim, Minseung",
        "Patents and registered software of Minseung Kim.",
        "ip/", "ip", body))


def build_redirects():
    for old, new, anchor, name in (("journals", "publications/", "#journals", "Publications"),
                                   ("conferences", "publications/", "#conferences", "Publications"),
                                   ("patents", "ip/", "", "Intellectual Property")):
        target = f"../{new}{anchor}"
        write(f"{old}/index.html", f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><title>Moved to {name}</title>
<link rel="canonical" href="{SITE}/{new}" /><meta name="robots" content="noindex" />
<meta http-equiv="refresh" content="0; url={target}" />
<script>location.replace('{target}');</script></head>
<body><p><a href="{target}">This page moved to {name}.</a></p></body></html>
""")


def build_404():
    body = """<section class="page-head"><h1 class="title">Page not found</h1>
<p class="lede">The page you are looking for does not exist. <a class="u" href="/">Go to the home page.</a></p></section>"""
    html = page("Page not found | Minseung Kim", "Page not found.", "404.html", "", body)
    # 404 can be served from any path, so use root-relative asset paths.
    html = (html.replace('href="assets/', 'href="/assets/').replace('href="styles.css"', 'href="/styles.css"')
            .replace('src="js/common.js"', 'src="/js/common.js"'))
    html = re.sub(r'<li><a href="(research/|publications/|ip/|news/|cv/)"', lambda m: f'<li><a href="/{m.group(1)}"', html)
    html = html.replace('<li><a href="./"', '<li><a href="/"').replace('<a class="brand" href="./">', '<a class="brand" href="/">')
    write("404.html", html)


def build_sitemap():
    urls = ["", "research/", "publications/", "ip/", "news/", "cv/"]
    body = "\n".join(f"  <url><loc>{SITE}/{u}</loc></url>" for u in urls)
    write("sitemap.xml", f'<?xml version="1.0" encoding="UTF-8"?>\n'
                         f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{body}\n</urlset>\n')


# ---------- marker replacement (CV page only) ----------
def fill(path, blocks):
    p = ROOT / path
    text = p.read_text(encoding="utf-8")
    for name, html in blocks.items():
        pat = re.compile(rf"(<!--BUILD:{re.escape(name)}-->)(.*?)(<!--/BUILD:{re.escape(name)}-->)", re.S)
        if not pat.search(text):
            sys.exit(f"marker BUILD:{name} not found in {path}")
        text = pat.sub(lambda m: f"{m.group(1)}\n{html}\n{m.group(3)}", text, count=1)
    p.write_text(text, encoding="utf-8", newline="\n")
    print("built", path)


# ---------- CV body (both language versions are pre-rendered; JS only toggles) ----------
ACTIVITY_EN = [  # Korean -> English for domestic conferences in the international CV
    (r"전력전자학회 (\d+)년도 전력전자학술대회", r"The Korean Institute of Power Electronics \1 Annual Conference"),
    (r"전력전자학회 (\d+)년도 추계학술대회", r"The Korean Institute of Power Electronics \1 Fall Conference"),
    (r"(\d+)년도 전력전자학술대회", r"The Korean Institute of Power Electronics \1 Annual Conference"),
    (r"(\d+)년도 추계학술대회", r"The Korean Institute of Power Electronics \1 Fall Conference"),
    (r"제(\d+)회 대한전기학회 하계학술대회", r"The \1th Korean Institute of Electrical Engineers Summer Conference"),
    (r"대한전기학회 하계학술대회", "The Korean Institute of Electrical Engineers Summer Conference"),
    (r"대한전기학회 추계학술대회", "The Korean Institute of Electrical Engineers Fall Conference"),
    (r"대한전기학회 전력계통연구회 춘계학술대회", "The Korean Institute of Electrical Engineers Power System Research Society Spring Conference"),
    (r"대한전기학회 전력기술부문회 동계세미나", "The Korean Institute of Electrical Engineers Power Technology Division Winter Seminar"),
    (r"대한전기학회 전기기기 및 에너지변환시스템 부문회 추계학술대회",
     "The Korean Institute of Electrical Engineers Electric Machinery and Energy Conversion Systems Division Fall Conference"),
    (r"한국신재생에너지학회 춘계학술대회", "Korean Society for New and Renewable Energy Spring Conference"),
    (r"한국신재생에너지학회", "Korean Society for New and Renewable Energy"),
    (r"대한전기학회", "The Korean Institute of Electrical Engineers"),
    (r"경주", "Gyeongju"), (r"평창", "Pyeongchang"), (r"제주", "Jeju"), (r"여수", "Yeosu"),
    (r"대구", "Daegu"), (r"인천", "Incheon"), (r"서울", "Seoul"), (r"대한민국", "South Korea"),
]


def to_english(text):
    for pat, rep in ACTIVITY_EN:
        text = re.sub(pat, rep, text)
    return text


def strip_ko_paren(s):
    return re.sub(r"\s*\([^()]*[가-힣][^()]*\)\s*$", "", s)


def cv_pubs(items, prefix, offset):
    out = []
    for i, it in enumerate(items):
        title = (f'<a href="{esc(it["url"])}" target="_blank" rel="noopener noreferrer">{esc(it["title"])}</a>'
                 if it.get("url") else esc(it["title"]))
        out.append(
            f'<div class="cv-pub-item"><div class="cv-pub-num">[{prefix}{offset + i + 1}]</div><div class="cv-pub-body">'
            f'<span class="pub-title-text">{title}</span>'
            f'<span class="pub-meta">{highlight(it["authors"], it.get("highlight"))} &mdash; '
            f'<em>{esc(it["venue"])}</em>, {esc(it["date"])}</span></div></div>')
    return "".join(out)


def cv_patents(items, offset, prefix="P"):
    def holder(it):
        return f' (copyright holder: {esc(it["holder"])})' if it.get("holder") else ""
    return "".join(
        f'<div class="cv-patent-item"><div class="cv-patent-num">[{prefix}{offset + i + 1}]</div><div class="cv-patent-body">'
        f'<span class="pub-title-text">{esc(it["title"])}</span>'
        f'<span class="pub-meta">{highlight(it["authors"], it.get("highlight"))} &mdash; '
        f'No. {esc(it["number"])}, {esc(it["date"])}{holder(it)}</span></div></div>'
        for i, it in enumerate(items))


def cv_section(title, inner, count=""):
    c = f' <span class="cv-count">{count}</span>' if count else ""
    return f'<section class="cv-section"><h2 class="cv-section-title">{title}{c}</h2>{inner}</section>'


def cv_doc(prof, jr, conf, pat, sc, pj, intl):
    def row(period, strong, sub):
        return (f'<div class="cv-edu-item"><div class="cv-edu-period">{esc(period)}</div>'
                f'<div class="cv-edu-body"><strong>{esc(strong)}</strong><span>{esc(sub)}</span></div></div>')

    name = prof["name"] if intl else f'{prof["name"]} ({prof["name_ko"]})'
    if sc:
        stats = (f'<span>{esc(sc["citations"])} citations &middot; h-index {esc(sc["h_index"])} '
                 f'&middot; i10-index {esc(sc["i10_index"])}</span>')
    else:
        stats = " &middot; ".join(
            f'<a href="{esc(l["url"])}" target="_blank" rel="noopener noreferrer">{esc(l["label"])}</a>'
            for l in prof["links"])
    header_html = (
        f'<header class="cv-header"><h1 class="cv-name">{esc(name)}</h1>'
        f'<div class="cv-title-line">{esc(prof["title"])} &middot; {esc(prof["affiliation"])}</div>'
        f'<div class="cv-contact"><span>{esc(prof["email"])}</span>{stats}</div></header>')

    edu = "".join(row(e["period"], e["degree"], strip_ko_paren(e["institution"]) if intl else e["institution"])
                  for e in prof["education"])
    exp = "".join(row(e["period"], e["company"], e["title"]) for e in prof["experiences"])
    interests = f'<div class="cv-interests">{esc(", ".join(prof["research_interests"]))}</div>'

    sci, kci = jr["sci"], jr["kci"]
    ci, cd = conf["international"], conf["domestic"]
    if intl:
        jr_html = cv_section("Journal Publications", cv_pubs(sci, "J", 0), f"({len(sci)} total)")
        cf_html = cv_section("Conference Papers", cv_pubs(ci, "C", 0), f"({len(ci)} total)")
        pt_html = ""
    else:
        jr_html = cv_section(
            "Journal Publications",
            f'<h3 class="cv-subsection">SCI</h3>{cv_pubs(sci, "J", 0)}'
            f'<h3 class="cv-subsection">KCI</h3>{cv_pubs(kci, "J", len(sci))}',
            f"({len(sci) + len(kci)} total: SCI {len(sci)}, KCI {len(kci)})")
        cf_html = cv_section(
            "Conference Papers",
            f'<h3 class="cv-subsection">International</h3>{cv_pubs(ci, "C", 0)}'
            f'<h3 class="cv-subsection">Domestic</h3>{cv_pubs(cd, "C", len(ci))}',
            f"({len(ci) + len(cd)} total: International {len(ci)}, Domestic {len(cd)})")
        reg, app = pat["registration"], pat["application"]
        pt_html = cv_section(
            "Patents",
            f'<h3 class="cv-subsection">Registration</h3>{cv_patents(reg, 0)}'
            f'<h3 class="cv-subsection">Application</h3>{cv_patents(app, len(reg))}',
            f"({len(reg) + len(app)} total: Registered {len(reg)}, Applied {len(app)})") + cv_section(
            "Registered Software", cv_patents(pat["software"], 0, "S"), f"({len(pat['software'])} total)") + cv_section(
            "Research Projects",
            "".join(f'<h3 class="cv-subsection">{esc(label)}</h3>' + "".join(row(p["period"], p["title"], p.get("agency", "")) for p in pj[k])
                    for k, label in PROJECT_GROUPS), f"({sum(len(pj[k]) for k, _ in PROJECT_GROUPS)} total)")

    svc = "".join(
        f'<div class="cv-activity-item"><div class="cv-service-role">{esc(s["role"])}</div><div>{esc(s["journal"])}</div></div>'
        for s in prof["academic_service"])
    acts = "".join(
        f'<div class="cv-activity-item"><div class="cv-activity-date">{esc(a["date"])}</div>'
        f'<div>{esc(to_english(a["description"]) if intl else a["description"])}{badges(a.get("badges"))}</div></div>'
        for a in prof["academic_activities"])

    return (header_html + cv_section("Education", edu) + cv_section("Experiences", exp)
            + cv_section("Research Interests", interests) + jr_html + cf_html + pt_html
            + cv_section("Academic Service", svc) + cv_section("Academic Activities", acts))


def cv_body(prof, jr, conf, pat, sc, pj):
    return (f'<div class="cv-doc" id="cv-doc-domestic">{cv_doc(prof, jr, conf, pat, sc, pj, False)}</div>\n'
            f'<div class="cv-doc" id="cv-doc-international" hidden>{cv_doc(prof, jr, conf, pat, sc, pj, True)}</div>')


def main():
    prof, jr, conf, pat, res, pj = (load(f) for f in
                                ("profile.json", "journals.json", "conferences.json", "patents.json", "research.json", "projects.json"))
    sc = load("scholar.json")
    build_home(prof, sc, res)
    build_research(res, prof, jr, conf, pj)
    build_publications(jr, conf, prof)
    build_ip(pat)
    build_news(prof, jr, pat)
    build_redirects()
    build_404()
    build_sitemap()
    fill("cv/index.html", {"header": header("cv", "../"), "footer": footer(),
                           "body": cv_body(prof, jr, conf, pat, sc, pj)})


if __name__ == "__main__":
    main()
