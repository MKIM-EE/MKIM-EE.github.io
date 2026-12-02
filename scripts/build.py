#!/usr/bin/env python3
"""Generate the static site from data/*.json (standard library only).

Usage (from repo root):  python scripts/build.py
Re-run this whenever data/*.json changes, then commit the regenerated HTML.

Generated files:
    index.html, research/index.html, publications/index.html, patents/index.html, 404.html, sitemap.xml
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
    ("Patents", "patents/", "patents"),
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
<meta property="og:image" content="{SITE}/assets/images/mkim.jpg" />
<meta name="twitter:card" content="summary" />
<meta name="twitter:title" content="{esc(title)}" />
<meta name="twitter:description" content="{esc(desc)}" />
<meta name="twitter:image" content="{SITE}/assets/images/mkim.jpg" />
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


def scripts(prefix):
    return f'<script src="{prefix}js/common.js"></script>\n<script>initSite();</script>'


def page(title, desc, path, active, body, head_extra=""):
    prefix = "../" * path.count("/")
    return f"""<!DOCTYPE html>
<html lang="en">
{head(title, desc, path, prefix, head_extra)}
<body>
{header(active, prefix)}
<main id="main" class="wrap">
{body}
</main>
{footer()}
{scripts(prefix)}
</body>
</html>
"""


# ---------- renderers ----------
def item(title, url, authors_html, meta_html):
    t = (f'<a class="t" href="{esc(url)}" target="_blank" rel="noopener noreferrer">{esc(title)}</a>'
         if url else f'<div class="t">{esc(title)}</div>')
    a = f'<div class="a">{authors_html}</div>' if authors_html else ""
    return f'<div class="item">{t}{a}<div class="m">{meta_html}</div></div>'


def pub_group(label, items):
    rows = "\n".join(
        item(it["title"], it.get("url"), highlight(it["authors"], it.get("highlight")),
             f'<em>{esc(it["venue"])}</em>, {esc(it["date"])}')
        for it in items
    )
    return f'<h3>{label}</h3>\n<div class="list">\n{rows}\n</div>'


def patent_list(items):
    rows = "\n".join(
        item(it["title"], None, highlight(it["authors"], it.get("highlight")),
             f'Patent No. {esc(it["number"])}, {esc(it["date"])}')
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
def build_home(prof, sc):
    name_ko = f' <br><span class="ko">{esc(prof["name_ko"])}</span>' if prof.get("name_ko") else ""
    lede = f'{esc(prof["title"])}<br>{esc(prof["affiliation"])}'
    tagline = (f'<p class="lede" style="margin-top:10px">{esc(prof["tagline"])}</p>'
               if prof.get("tagline") else "")
    links = "".join(
        f'<a class="u" href="{esc(l["url"])}" target="_blank" rel="noopener noreferrer">{esc(l["label"])}</a>'
        for l in prof["links"])
    stats = (f'<p class="stats"><a href="{esc(sc["url"])}" target="_blank" rel="noopener noreferrer" '
             f'title="Google Scholar"><b>{sc["citations"]}</b> citations &nbsp;&middot;&nbsp; h-index '
             f'<b>{sc["h_index"]}</b> &nbsp;&middot;&nbsp; i10-index <b>{sc["i10_index"]}</b></a></p>')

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

    body = f"""<section class="hero"><div>
<h1 class="name">{esc(prof["name"])}{name_ko}</h1>
<p class="lede">{lede}</p>
{tagline}
{stats}
<p class="contact"><a class="u" href="mailto:{esc(prof["email"])}">{esc(prof["email"])}</a>{links}</p>
</div>
<img class="photo" src="{esc(prof["photo"])}" alt="{esc(prof["name"])}" width="120" height="150"></section>

<section class="row"><h2 class="label">Education</h2><div>
{edu}
</div></section>

<section class="row"><h2 class="label">Experience</h2><div>
{exp}
</div></section>

<section class="row"><h2 class="label">Academic<br>service</h2><div>
{svc}
</div></section>

<section class="row"><h2 class="label">Academic<br>activities</h2><div>
<details class="fold"><summary>Show all ({len(acts)})</summary>
{act_rows}
</details>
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
        "", "about", body, extra))


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def _banner():
    """Decorative 3D scene (js/research-banner.js + assets/vendor/three.min.js); full viewport width."""
    return (
        '<div class="banner-full"><div class="stage" id="banner3d">'
        '<canvas aria-hidden="true"></canvas>'
        '<span class="b-label" aria-hidden="true">DAB converter</span>'
        '<span class="b-label" aria-hidden="true">EE-core transformer</span>'
        '<span class="b-label" aria-hidden="true">Neural-network surrogate</span>'
        '<button type="button" class="b-toggle" aria-pressed="false">Pause</button>'
        '</div></div>\n'
        '<p class="banner-cap">Winding current in a dual-active-bridge converter drives flux around an EE-core '
        'transformer. Simulation data from the core trains a neural-network surrogate, which feeds optimized '
        'design parameters back to the converter. Illustration, not to scale.</p>')


def build_research(res, prof):
    for e in res["earlier"]:  # fail loudly on a typo in role
        if e["role"] not in ("core", "supporting"):
            sys.exit(f'research.json: unknown role in "{e["title"]}"')
    cards = "\n".join(
        f'<article class="proj"><h3>{esc(p["title"])}</h3><p>{esc(p["description"])}</p></article>'
        for p in res["current"])
    older = "\n".join(
        f'<div class="item"><div class="t" style="font-weight:500">{esc(e["title"])}'
        f'<span class="badge{" award" if e["role"] == "core" else ""}">{"Core" if e["role"] == "core" else "Supporting"}</span></div></div>'
        for e in res["earlier"])
    tags = "".join(f"<li>{esc(k)}</li>" for k in prof["research_interests"])
    body = f"""<section class="page-head"><h1 class="title">Research</h1>
<ul class="tags" aria-label="Research interests">{tags}</ul></section>
{_banner()}
<section class="row"><h2 class="label">Current</h2><div class="projects">
{cards}
</div></section>
<section class="row"><h2 class="label">Earlier<br>work</h2><div>
{older}
</div></section>"""
    write("research/index.html", page(
        "Research | Kim, Minseung",
        "Research of Minseung Kim: machine learning-based optimal design of high-frequency transformers and magnetic components.",
        "research/", "research", body,
        '<script defer src="../assets/vendor/three.min.js"></script>\n'
        '<script defer src="../js/research-banner.js"></script>\n'))


def build_publications(jr, conf):
    nj, nc = len(jr["sci"]) + len(jr["kci"]), len(conf["international"]) + len(conf["domestic"])
    body = f"""<section class="page-head"><h1 class="title">Publications</h1>
<nav class="subnav" aria-label="Sections"><a href="#journals">Journals</a><a href="#conferences">Conferences</a></nav>
</section>

<section class="pub-section" id="journals">
<h2>Journals <span class="count">{nj}</span></h2>
{pub_group("SCI", jr["sci"])}
{pub_group("KCI", jr["kci"])}
</section>

<section class="pub-section" id="conferences">
<h2>Conferences <span class="count">{nc}</span></h2>
{pub_group("International", conf["international"])}
{pub_group("Domestic", conf["domestic"])}
</section>"""
    write("publications/index.html", page(
        "Publications | Kim, Minseung",
        "Journal papers and conference papers by Minseung Kim.",
        "publications/", "publications", body))


def build_patents(pat):
    nr, na = len(pat["registration"]), len(pat["application"])
    body = f"""<section class="page-head"><h1 class="title">Patents</h1>
<nav class="subnav" aria-label="Sections"><a href="#registered">Registered</a><a href="#applied">Applied</a></nav>
</section>

<section class="pub-section" id="registered">
<h2>Registered <span class="count">{nr}</span></h2>
{patent_list(pat["registration"])}
</section>

<section class="pub-section" id="applied">
<h2>Applied <span class="count">{na}</span></h2>
{patent_list(pat["application"])}
</section>"""
    write("patents/index.html", page(
        "Patents | Kim, Minseung",
        "Registered and pending patents of Minseung Kim.",
        "patents/", "patents", body))


def build_redirects():
    for old, anchor in (("journals", "journals"), ("conferences", "conferences")):
        target = f"../publications/#{anchor}"
        write(f"{old}/index.html", f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><title>Moved to Publications</title>
<link rel="canonical" href="{SITE}/publications/" /><meta name="robots" content="noindex" />
<meta http-equiv="refresh" content="0; url={target}" />
<script>location.replace('{target}');</script></head>
<body><p><a href="{target}">This page moved to Publications.</a></p></body></html>
""")


def build_404():
    body = """<section class="page-head"><h1 class="title">Page not found</h1>
<p class="lede">The page you are looking for does not exist. <a class="u" href="/">Go to the home page.</a></p></section>"""
    html = page("Page not found | Minseung Kim", "Page not found.", "404.html", "", body)
    # 404 can be served from any path, so use root-relative asset paths.
    html = (html.replace('href="assets/', 'href="/assets/').replace('href="styles.css"', 'href="/styles.css"')
            .replace('src="js/common.js"', 'src="/js/common.js"'))
    html = re.sub(r'<li><a href="(research/|publications/|patents/|cv/)"', lambda m: f'<li><a href="/{m.group(1)}"', html)
    html = html.replace('<li><a href="./"', '<li><a href="/"').replace('<a class="brand" href="./">', '<a class="brand" href="/">')
    write("404.html", html)


def build_sitemap():
    urls = ["", "research/", "publications/", "patents/", "cv/"]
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
    (r"대구", "Daegu"), (r"인천", "Incheon"), (r"대한민국", "South Korea"),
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


def cv_patents(items, offset):
    return "".join(
        f'<div class="cv-patent-item"><div class="cv-patent-num">[P{offset + i + 1}]</div><div class="cv-patent-body">'
        f'<span class="pub-title-text">{esc(it["title"])}</span>'
        f'<span class="pub-meta">{highlight(it["authors"], it.get("highlight"))} &mdash; '
        f'No. {esc(it["number"])}, {esc(it["date"])}</span></div></div>'
        for i, it in enumerate(items))


def cv_section(title, inner, count=""):
    c = f' <span class="cv-count">{count}</span>' if count else ""
    return f'<section class="cv-section"><h2 class="cv-section-title">{title}{c}</h2>{inner}</section>'


def cv_doc(prof, jr, conf, pat, sc, intl):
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
            f"({len(reg) + len(app)} total: Registered {len(reg)}, Applied {len(app)})")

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


def cv_body(prof, jr, conf, pat, sc):
    return (f'<div class="cv-doc" id="cv-doc-domestic">{cv_doc(prof, jr, conf, pat, sc, False)}</div>\n'
            f'<div class="cv-doc" id="cv-doc-international" hidden>{cv_doc(prof, jr, conf, pat, sc, True)}</div>')


def main():
    prof, jr, conf, pat, res = (load(f) for f in
                                ("profile.json", "journals.json", "conferences.json", "patents.json", "research.json"))
    sc = load("scholar.json")
    build_home(prof, sc)
    build_research(res, prof)
    build_publications(jr, conf)
    build_patents(pat)
    build_redirects()
    build_404()
    build_sitemap()
    fill("cv/index.html", {"header": header("cv", "../"), "footer": footer(),
                           "body": cv_body(prof, jr, conf, pat, sc)})


if __name__ == "__main__":
    main()
