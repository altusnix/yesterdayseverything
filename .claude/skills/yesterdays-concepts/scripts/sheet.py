"""The contact sheet: every asset from every run on one page that opens with a double click."""
import os
import urllib.parse

from board import COLORS, CSS, FITS, MARKS, MIME, counts, data_uri, esc, fit_tag, link, logo, measured, player, table

STATES = {"saved": "Saved", "new": "On a board", "seen": "On a board", "passed": "Passed"}

MORE_CSS = """
.sheet{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,350px),1fr));gap:22px;align-items:start}
.sheet .pic{height:270px}.sheet .card{height:100%}
.tools label{display:grid;font-size:14px}.tools select,.tools input[type=search]{font:inherit;font-size:16px;min-height:40px;width:160px;padding:6px 10px;border:1.5px solid var(--ink);border-radius:0;background:#fff;color:#17181c}
.tools .check{display:flex;align-items:center;gap:8px;align-self:end;min-height:40px;font-size:16px}.tools .check input{width:20px;height:20px;accent-color:#17181c}
.tools output{align-self:end;min-height:40px;display:flex;align-items:center;font-weight:600}
dl{display:grid;grid-template-columns:104px 1fr;gap:3px 10px;margin:4px 0 0;font-size:14px}dt{font-weight:600}dd{margin:0;overflow-wrap:anywhere;min-width:0}
.card h3{font-size:14px;margin:10px 0 2px;padding-top:8px;border-top:1px solid #d6d7d3}
.card table{font-size:13px;table-layout:fixed}.card th,.card td{padding:3px 4px;overflow-wrap:anywhere;vertical-align:top}
.card th:first-child,.card td:first-child{padding-left:0;width:50%}
.plain .more{display:none}.plain .sheet{grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr))}.plain .pic{height:200px}
.none{font-size:19px;margin:32px 0}
.sums{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:0 32px;align-items:start}
main{padding-bottom:64px}
@media(max-width:700px){.tools{position:static}.tools label,.tools select,.tools input[type=search]{width:100%}.tools label{flex:1 1 140px}}
@media print{.tools,.none{display:none}body{background:#fff;font-size:11px}header{padding:12px 0;background:#fff;color:#17181c}.logo{filter:invert(1);width:48px}main{padding:0}
.sheet{grid-template-columns:repeat(3,1fr);gap:10px}.card{break-inside:avoid;border:1px solid #999}.sheet .pic{height:170px;print-color-adjust:exact}h2{break-after:avoid}}
"""

JS = """
const cards=[...document.querySelectorAll('.card')],tools=document.querySelector('.tools'),picks=[...tools.querySelectorAll('select')];
function show(){
  const words=document.getElementById('find').value.toLowerCase().split(/\\s+/).filter(Boolean);let n=0;
  cards.forEach(c=>{
    const ok=picks.every(s=>!s.value||c.dataset[s.id].split('|').includes(s.value))&&words.every(w=>c.textContent.toLowerCase().includes(w));
    c.hidden=!ok;n+=ok;
  });
  document.querySelectorAll('section.group').forEach(s=>s.hidden=!s.querySelector('.card:not([hidden])'));
  document.querySelector('.none').hidden=n>0;
  document.querySelector('.tools output').textContent=n+(n===1?' asset':' assets');
  document.body.classList.toggle('plain',!document.getElementById('details').checked);
}
tools.addEventListener('input',show);show();
"""


def facts(pairs):
    return "<dl>" + "".join(f"<dt>{esc(k)}</dt><dd>{v}</dd>" for k, v in pairs if v) + "</dl>"


def picture(a, root):
    path = os.path.join(root, "Search history", "runs", a["run"], a.get("thumb_file") or "")
    ext = os.path.splitext(path)[1]
    if ext not in MIME or not os.path.exists(path):
        if a["kind"] == "sound":
            saved = a.get("saved_as") and os.path.exists(os.path.join(root, a["saved_as"]))
            return player(urllib.parse.quote(a["saved_as"]), local=True) if saved else player(a["file"])
        return "<span>No preview. Open the item page</span>"
    # Saved picks travel inside the page. The rest load from Search history, so the page stays small.
    src = data_uri(path, "image/" + MIME[ext]) if a["state"] == "saved" else urllib.parse.quote(os.path.relpath(path, root))
    return f'<img src="{esc(src)}" alt="{esc(a["title"])}" loading="lazy">'


def card(a, root, shots, lookup):
    how, saved = a["found_by"][0], a["state"] == "saved"
    size = measured(a)
    if a.get("bytes"):
        size += f', {a["bytes"] / 1e6:.1f} MB'
    where = ""
    if a.get("saved_as"):
        there = os.path.exists(os.path.join(root, a["saved_as"]))
        where = f'<a href="{esc(urllib.parse.quote(a["saved_as"]))}">{esc(a["saved_as"])}</a>' if there else \
            f'{esc(a["saved_as"])} <strong>(moved, renamed or deleted since)</strong>'
    rows = ""
    for label, field in (("Term", "term"), ("Keyword", "keyword"), ("Added word", "added"), ("Archive", "archive"), ("Filters", "filters")):
        s = lookup[field].get(how[field])
        if s:
            rows += f"<tr><td><strong>{label}:</strong> {esc(how[field])}</td>" + "".join(f'<td class="n">{s[k]}</td>' for k in ("found", "usable", "picked")) + "</tr>"
    also = "; ".join(f'{x["term"]} in {x["archive"]}' for x in a["found_by"][1:])
    status = "saved" if saved else "passed" if a["state"] == "passed" else "new"
    data = {"playlist": a["playlist"], "episode": a["episode"], "shot": shots[a["shot"]], "use": "|".join(a["uses"]), "archive": how["archive"],
            "keyword": how["keyword"], "rights": MARKS[a["status"]], "status": STATES[status],
            "type": a["type"], "fit": FITS.get(a.get("fit"), "Not reviewed")}
    attrs = " ".join(f'data-{k}="{esc(v)}"' for k, v in data.items())
    return f"""<article class="card" {attrs}><div class="pic">{picture(a, root)}</div><div class="body">
<div class="t">{link(a['url'], a['title'])}</div>
<div class="tags">{fit_tag(a)}<span class="tag">{esc(a['type'])}</span><span class="tag {esc(a['status'])}">{MARKS[a['status']]}</span><span class="tag">{STATES[status]}</span></div>
<div class="more">{facts([("Episode", esc(a['episode'])), ("Asset type", esc(a['type'])), ("Relevance", esc(a.get('fit_why') or '')),
    ("Shows", esc(', '.join(a.get('keywords') or []))), ("Shot type", esc(shots[a['shot']])), ("Suggested use", esc(', '.join(a['uses']))),
    ("Date", esc(a['date'])), ("Creator", esc(a['creator'])), ("Collection", esc(a['collection'])), ("Size", esc(size)), ("File", where),
    ("Passed for", esc(a.get('passed_for') or '')), ("Looks like", esc(a.get('alike') or ''))])}
<h3>Rights and credit</h3>{facts([("Wording", esc(a['rights'] or 'None in the search result')), ("Why", esc(a['why'])), ("On screen", esc(a['credit'])),
    ("Description", esc(a['source']))])}
<h3>How it was found</h3>{facts([("Search term", esc(how['term'])), ("Keyword", esc(how['keyword'])), ("Added word", esc(how['added'] or 'None')),
    ("Filters", esc(how['filters'])), ("Archive", esc(how['archive'])), ("Result no.", esc(how['position'] or 'Guided search')), ("Also found by", esc(also)),
    ("Searched", esc(how['date'])), ("Saved", esc(a.get('saved_on') or '')), ("Board", esc(f"No. {a['n']} on {a['run']}")),
    ("Also on", esc(', '.join(a['also_on'])))])}
<h3>How those searches did, all runs</h3><table><tr><th>Search data</th><th class="n">Found</th><th class="n">Usable</th><th class="n">Picked</th></tr>{rows}</table>
</div></div></article>"""


def write(path, assets, stats, root, shots, uses, made):
    lookup = {f: {r["name"]: r for r in stats[k]} for f, k in
              (("term", "terms"), ("keyword", "keywords"), ("added", "added"), ("archive", "archives"), ("filters", "filters"))}
    saved = [a for a in assets if a["state"] == "saved"]
    groups = {}
    for a in sorted(assets, key=lambda a: (a["playlist"], a["episode"], a["state"] != "saved", list(shots).index(a["shot"]), a["n"])):
        groups.setdefault((a["playlist"], a["episode"]), []).append(a)
    body = "".join(f'<section class="group"><h2>{esc(ep)}</h2><p class="lede">{esc(pl)}. {sum(a["state"] == "saved" for a in rows)} saved, {len(rows)} found.</p>'
                   f'<div class="sheet">{"".join(card(a, root, shots, lookup) for a in rows)}</div></section>' for (pl, ep), rows in groups.items())

    def choose(name, label, values, on=""):
        return f'<label>{label}<select id="{name}"><option value="">All</option>' + "".join(
            f'<option{" selected" if v == on else ""}>{esc(v)}</option>' for v in values) + "</select></label>"

    def have(get):
        return sorted({get(a) for a in assets})

    by_shot = [(v, sum(a["shot"] == k for a in saved)) for k, v in shots.items()]
    by_use = [(u, sum(u in a["uses"] for a in saved)) for u in uses]
    tools = (choose("status", "Status", dict.fromkeys(STATES.values()), "Saved" if saved else "") + choose("playlist", "Playlist", have(lambda a: a["playlist"]))
             + choose("episode", "Episode", have(lambda a: a["episode"])) + choose("shot", "Shot type", shots.values())
             + choose("type", "Asset type", have(lambda a: a["type"])) + choose("fit", "Relevance", [*FITS.values(), "Not reviewed"])
             + choose("use", "Suggested use", uses) + choose("rights", "Rights", MARKS.values())
             + choose("archive", "Archive", have(lambda a: a["found_by"][0]["archive"])) + choose("keyword", "Search keyword", have(lambda a: a["found_by"][0]["keyword"])))
    early = "This is an early sample, so treat the numbers as a hint. " if stats["runs"] < 5 else ""
    mb = sum(a.get("bytes") or 0 for a in saved) / 1e6
    page = f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Contact sheet: Yesterday's Everything</title><style>{COLORS}{CSS}{MORE_CSS}</style></head><body>
<header>{logo(root, "white")}<div><h1>Contact sheet</h1><p>{len(saved)} saved from {len(assets)} found, across {len(groups)} episode{'s' * (len(groups) != 1)}. Saved files take up {mb:,.0f} MB.</p>
<p class="small">Updated {esc(made)}</p></div></header>
<main><div class="tools">{tools}<label>Find<input type="search" id="find" placeholder="Any word"></label>
<label class="check"><input type="checkbox" id="details" checked>Show details</label><output aria-live="polite"></output></div>
<p class="none" hidden>Nothing matches. Set Status to All, or clear a filter.</p>{body}
<section><h2>Totals</h2><p class="lede">{early}Found, usable and picked count every run so far.</p>
<div class="sums"><div>{counts('Saved, by shot type', [r for r in by_shot if r[1]])}</div><div>{counts('Saved, by suggested use', [r for r in by_use if r[1]])}</div>
<div>{counts('Left off the boards', stats['removed'])}</div><div>{counts('Passed on for', stats['passed'])}</div></div>
{table('Search terms', stats['terms'])}{table('Keywords', stats['keywords'])}{table('Added words', stats['added'])}{table('Filters', stats['filters'])}{table('Archives', stats['archives'])}</section></main>
<script>{JS}</script></body></html>"""
    temp = path + ".tmp"
    with open(temp, "w", encoding="utf-8") as f:
        f.write(page)
    os.replace(temp, path)
