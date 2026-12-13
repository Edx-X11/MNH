#!/usr/bin/env python3
# Builds this project's website into _site/ for GitHub Pages. (c) 2026 Maddie/Matta (E_DX).
"""python3 site/build.py [--out DIR]

site/index.html is the home page, as written. Any Markdown pages listed in site/site.json are turned into pages that
share its header and footer. Everything in site/static/ is copied alongside, and robots.txt, sitemap.xml and CNAME are
written from the address in site.json. Needs the `markdown` package only if site.json lists Markdown pages.
"""
import html, json, re, shutil, sys
from pathlib import Path

SITE = Path(__file__).resolve().parent
ROOT = SITE.parent

def main():
    out = Path(sys.argv[sys.argv.index("--out") + 1]) if "--out" in sys.argv else ROOT / "_site"
    cfg = json.loads((SITE / "site.json").read_text(encoding="utf-8"))
    url = cfg["url"].rstrip("/") + "/"
    shutil.rmtree(out, ignore_errors=True)
    shutil.copytree(SITE / "static", out)
    home = (SITE / "index.html").read_text(encoding="utf-8")
    (out / "index.html").write_text(home, encoding="utf-8")
    (out / ".nojekyll").write_text("")
    pages = [url]

    if cfg.get("pages"):
        import markdown
        head, rest = home.split("<main>", 1)
        foot = rest.split("</main>", 1)[1]
        for p in cfg["pages"]:
            body = markdown.markdown((ROOT / p["src"]).read_text(encoding="utf-8"), extensions=["tables", "sane_lists"])
            page_url = url + p["out"]
            h = re.sub(r"<title>.*?</title>", f"<title>{html.escape(p['title'])}</title>", head, count=1, flags=re.S)
            h = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m.group(1) + html.escape(p["description"], quote=True), h, count=1)
            h = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda m: m.group(1) + page_url, h, count=1)
            h = re.sub(r'(<meta property="og:url" content=")[^"]*', lambda m: m.group(1) + page_url, h, count=1)
            h = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + html.escape(p["title"], quote=True), h, count=1)
            h = re.sub(r'\s*<script type="application/ld\+json">.*?</script>', "", h, count=1, flags=re.S)
            (out / p["out"]).write_text(f'{h}<main>\n<article class="prose">\n{body}\n</article>\n</main>{foot}', encoding="utf-8")
            pages.append(page_url)

    host = url.split("//", 1)[1].rstrip("/")
    (out / "CNAME").write_text(host + "\n")
    (out / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {url}sitemap.xml\n")
    (out / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                     + "".join(f"  <url><loc>{u}</loc></url>\n" for u in pages) + "</urlset>\n", encoding="utf-8")

    # every local file a page refers to must exist
    missing = []
    for f in out.glob("*.html"):
        for ref in re.findall(r'(?:href|src)="([^"#?:]+)"', f.read_text(encoding="utf-8")):
            if not ref.startswith(("/", "mailto")) and not (out / ref).exists():
                missing.append(f"{f.name} -> {ref}")
    if missing:
        sys.exit("Missing files:\n  " + "\n  ".join(missing))
    print(f"Built {out}: {len(pages)} pages for {url}")

if __name__ == "__main__":
    main()
