"""The picture board: one self-contained web page, in the same plain style for every playlist."""
import base64
import html
import os

THEME = {"bar": "#17181c", "on": "#ffffff", "alt": "#e3e4e0", "onalt": "#17181c", "page": "#f5f5f3", "ink": "#17181c", "head": "#17181c"}
COLORS = ":root{" + "".join(f"--{k}:{v};" for k, v in THEME.items()) + "}"
MARKS = {"use": "Free to use", "check": "Check first"}
STATES = {"new": "New", "seen": "Seen before", "saved": "Already saved", "passed": "Passed"}
FITS = {"proves": "Proves the story", "scene": "Sets the scene", "off": "Off topic"}
MIME = {".jpg": "jpeg", ".png": "png", ".gif": "gif", ".webp": "webp", ".svg": "svg+xml"}

CSS = """
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;background:var(--page);color:var(--ink);font:500 16px/1.5 "Helvetica Neue",Arial,sans-serif}
h1,h2{font-weight:700;line-height:1.1;margin:0;text-wrap:balance}
header{background:var(--bar);color:var(--on);padding:32px clamp(16px,4vw,56px);display:flex;gap:20px clamp(20px,3vw,40px);align-items:flex-start}
header div{min-width:0}.logo{width:clamp(48px,7vw,84px);height:auto;flex:none}
h1{font-size:clamp(32px,5vw,56px)}
header p{max-width:62ch;margin:14px 0 0;font-size:19px}header .small{font-size:16px}
main{padding:0 clamp(16px,4vw,56px) 130px}
h2{font-size:30px;color:var(--head);margin:44px 0 4px}h3{font-size:18px;margin:28px 0 6px}
.lede{margin:0 0 16px;max-width:65ch}
.ready{background:var(--alt);color:var(--onalt);padding:16px clamp(16px,4vw,56px)}.ready strong{font-size:20px}
.tools{position:sticky;top:0;z-index:2;background:var(--page);padding:12px 0;display:flex;flex-wrap:wrap;gap:12px;border-bottom:2px solid var(--ink)}
label{font-weight:600}select,button{font:inherit;color:inherit;background:#fff;border:1.5px solid var(--ink);border-radius:0;min-height:40px;padding:6px 10px;max-width:100%}
.tools select{color:#17181c}button{background:var(--bar);color:var(--on);border-color:var(--bar);font-weight:600;cursor:pointer}
:focus-visible{outline:3px solid var(--head);outline-offset:2px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr));gap:20px}
.card{background:#fff;color:#17181c;display:flex;flex-direction:column;border:2px solid transparent;min-width:0}
.card.picked{border-color:var(--head)}.card.passed{opacity:.6}
.pic{display:block;height:210px;background:#dfe0dc;position:relative}.pic img{width:100%;height:100%;object-fit:contain;display:block}
.pic span{position:absolute;inset:0;display:grid;place-items:center;padding:16px;text-align:center}
.no{position:absolute;left:0;top:0;background:#17181c;color:#fff;padding:2px 10px;font-weight:600;z-index:1}
.body{padding:12px 14px 14px;display:flex;flex-direction:column;gap:7px;flex:1}
.t{font-weight:600;line-height:1.3;overflow-wrap:anywhere}.meta{font-size:14px;overflow-wrap:anywhere}
.tags{display:flex;flex-wrap:wrap;gap:6px}.tag{font-size:13px;font-weight:600;padding:2px 8px;border:1.5px solid #17181c}
.tag.use{background:#1f4d3a;color:#fff;border-color:#1f4d3a}.tag.check{background:#ffd9d2;border-color:#ffd9d2}
.tag.proves{background:#1a4fa3;color:#fff;border-color:#1a4fa3}.tag.scene{background:#dfe7f7;border-color:#dfe7f7}.tag.off{background:#d6d7d3;border-color:#d6d7d3}
details{font-size:14px}summary{cursor:pointer;font-weight:600}
.choose{margin-top:auto;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding-top:6px}
.choose label{display:flex;gap:7px;align-items:center;min-height:40px}.choose input{width:20px;height:20px;accent-color:#17181c}
.choose select{font-size:14px;flex:1;min-width:120px}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;background:#fff;color:#17181c;font-variant-numeric:tabular-nums}
th,td{text-align:left;padding:7px 12px;border-bottom:1px solid #d6d7d3}th{font-weight:600}td.n,th.n{text-align:right}
.bar{position:fixed;inset:auto 0 0;background:#17181c;color:#fff;padding:12px clamp(16px,4vw,56px);display:flex;gap:16px;align-items:center;flex-wrap:wrap;z-index:3}
.bar output{flex:1;min-width:200px;overflow-wrap:anywhere}.bar button{background:#fff;color:#17181c;border-color:#fff}
@media(max-width:700px){.tools{position:static}}
@media(max-width:560px){header{flex-direction:column}}
a{color:var(--head)}.card a{color:#1a4fa3}ul{margin:6px 0;padding-left:20px}
"""

JS = """
const cards=[...document.querySelectorAll('.card')],out=document.querySelector('output');
function message(){
  const save=cards.filter(c=>c.querySelector('input')?.checked).map(c=>c.dataset.n);
  const pass=cards.filter(c=>c.querySelector('select')?.value).map(c=>c.dataset.n+' ('+c.querySelector('select').value+')');
  cards.forEach(c=>c.classList.toggle('picked',!!c.querySelector('input')?.checked));
  return [save.length&&'Save '+save.join(', ')+'.',pass.length&&'Pass on '+pass.join(', ')+'.'].filter(Boolean).join(' ');
}
document.addEventListener('change',e=>{
  if(e.target.closest('.tools')){
    const v=id=>document.getElementById(id).value;
    cards.forEach(c=>c.hidden=!((!v('use')||c.dataset.use.includes('|'+v('use')+'|'))&&(!v('rights')||c.dataset.rights===v('rights'))&&(!v('state')||c.dataset.state===v('state'))&&(!v('fit')||c.dataset.fit===v('fit'))&&(!v('type')||c.dataset.type===v('type'))));
    document.querySelectorAll('section.shot').forEach(s=>s.hidden=!s.querySelector('.card:not([hidden])')&&!!(v('use')||v('rights')||v('state')||v('fit')||v('type')));
    return;
  }
  const c=e.target.closest('.card');
  if(c){if(e.target.type==='checkbox'&&e.target.checked)c.querySelector('select').value='';
    if(e.target.tagName==='SELECT'&&e.target.value)c.querySelector('input').checked=false;}
  out.textContent=message()||'Tick the ones to save, then copy your choices.';
});
document.getElementById('copy').addEventListener('click',async e=>{
  const m=message();if(!m)return;
  try{await navigator.clipboard.writeText(m);e.target.textContent='Copied. Paste it in the chat';}
  catch{const r=document.createRange();r.selectNodeContents(out);getSelection().removeAllRanges();getSelection().addRange(r);e.target.textContent='Selected. Copy it now';}
  setTimeout(()=>e.target.textContent='Copy my choices',4000);
});
"""


def esc(v):
    return html.escape(str(v if v is not None else ""), quote=True)


def link(url, label):
    return f'<a href="{esc(url)}" target="_blank" rel="noopener noreferrer">{esc(label)}</a>' if str(url).startswith("https://") else esc(label)


def data_uri(path, kind):
    with open(path, "rb") as f:
        return f"data:{kind};base64," + base64.b64encode(f.read()).decode()


def logo(root, ink):
    """The channel's Y from the user's brand kit, exactly as it is there. Ink is black or white. Empty if the kit isn't beside the assets folder."""
    path = os.path.join(root, "..", "Branding", "yesterdays-everything-brand-kit", "assets", "One-color", f"one-mark-{ink}.svg")
    if not os.path.isfile(path):
        return ""
    return f'<img class="logo" src="{data_uri(path, "image/svg+xml")}" alt="Yesterday’s Everything" width="56">'


def player(src, local=False):
    if local or str(src).startswith("https://"):
        return f'<span><audio controls preload="none" src="{esc(src)}" style="width:100%"></audio></span>'
    return "<span>Listen on the item page</span>"


def measured(r):
    parts = [f'{r["width"]:,} x {r["height"]:,} px'] if r["width"] and r["kind"] != "sound" else []
    if r.get("seconds"):
        parts.append(f'{r["seconds"] // 60}:{r["seconds"] % 60:02} long')
    return ", ".join(parts) or "Size not listed"


def fit_tag(r):
    return f'<span class="tag {esc(r["fit"])}">{FITS[r["fit"]]}</span>' if r.get("fit") in FITS else ""


def card(r, folder, reasons):
    ext = os.path.splitext(r.get("thumb_file") or "")[1]
    pic = f'<img src="{data_uri(os.path.join(folder, r["thumb_file"]), "image/" + MIME[ext])}" alt="{esc(r["title"])}" loading="lazy">' \
        if ext in MIME else player(r["file"]) if r["kind"] == "sound" else "<span>No preview. Open the item page</span>"
    size = measured(r)
    how = r["found_by"][0]
    def note(label, words):
        return f'<p class="meta" style="margin:0"><strong>{label}:</strong> {esc(words)}</p>' if words else ""

    aim = note("Looking for", how.get("shows")) + note("A good result", how.get("good") or how.get("look_for")) + note("Rules it out", how.get("not")) + note("Supports", how.get("fact")) + note("Avoid", "; ".join(how.get("avoid") or []))
    notes = aim + f'<p class="meta" style="margin:0"><strong>Relevance:</strong> {esc(r["fit_why"])}</p>' if r.get("fit_why") else aim
    if r.get("keywords"):
        notes += f'<p class="meta" style="margin:0"><strong>Keywords:</strong> {esc(", ".join(r["keywords"]))}</p>'
    if r.get("saved_as"):
        notes += f'<p class="meta" style="margin:0">Saved in {esc(r["saved_as"])}</p>'
    if r.get("alike"):
        notes += f'<p class="meta" style="margin:0"><strong>Looks like {esc(r["alike"])}.</strong> Keep one copy</p>'
    if r.get("passed_for"):
        notes += f'<p class="meta" style="margin:0">Passed: {esc(r["passed_for"])}</p>'
    more = "".join(f'<li>{esc(x["term"])} in {esc(x["archive"])}</li>' for x in r["found_by"][1:])
    choose = "" if r["state"] == "saved" else (
        f'<div class="choose"><label><input type="checkbox"> Save No. {r["n"]}</label>'
        f'<select aria-label="Pass on No. {r["n"]}"><option value="">Pass because...</option>'
        + "".join(f"<option>{esc(x)}</option>" for x in reasons) + "</select></div>")
    return f"""<article class="card {'passed' if r['state'] == 'passed' else ''}" data-n="{r['n']}" data-use="|{esc('|'.join(r['uses']))}|" data-rights="{esc(r['status'])}" data-state="{esc(r['state'])}" data-fit="{esc(r.get('fit'))}" data-type="{esc(r.get('type'))}">
<div class="pic"><b class="no">{r['n']}</b>{pic}</div><div class="body">
<div class="t">{link(r['url'], r['title'])}</div>
<div class="meta">{esc(' · '.join(x for x in (r['date'], r['collection'], size) if x))}</div>
<div class="tags">{fit_tag(r)}<span class="tag">{esc(r.get('type') or 'Type not set')}</span><span class="tag {esc(r['status'])}">{MARKS[r['status']]}</span>{"<span class='tag'>US only</span>" if r.get("us_only") else ""}<span class="tag">{STATES[r['state']]}</span></div>
<div class="meta"><strong>Suggested use:</strong> {esc(', '.join(r['uses']))}</div>{notes}
<details><summary>Rights and search data</summary><ul><li>Rights wording: {esc(r['rights'] or 'none in the search result')}</li><li>Why: {esc(r['why'])}</li>{"<li>Site terms: " + esc(r["terms"]) + "</li>" if r.get("terms") else ""}
<li>Search term: {esc(how['term'])}</li><li>Keyword: {esc(how['keyword'])}</li><li>Added word: {esc(how['added'] or 'none')}</li><li>Filters: {esc(how['filters'])}</li>
<li>Archive: {esc(how['archive'])}, result {esc(how['position'] or 'from guided search')}</li>{more and '<li>Also found by:<ul>' + more + '</ul></li>'}</ul></details>{choose}</div></article>"""


def table(title, rows):
    if not rows:
        return ""
    cols = (("searches", "Searches"), ("found", "Found"), ("usable", "Usable"), ("new", "New"), ("seen", "Seen before"), ("picked", "Picked"))
    return f"<h3>{title}</h3><div class='scroll'><table><tr><th>Name</th>" + "".join(f"<th class='n'>{c}</th>" for _, c in cols) + "</tr>" + "".join(
        f"<tr><td>{esc(r['name'])}</td>" + "".join(f"<td class='n'>{r[k]}</td>" for k, _ in cols) + "</tr>" for r in rows) + "</table></div>"


def counts(title, rows):
    return rows and f"<h3>{title}</h3><div class='scroll'><table>" + "".join(
        f"<tr><td>{esc(k)}</td><td class='n'>{v}</td></tr>" for k, v in rows) + "</table></div>" or ""


def write(path, run, stats, ready, shots, uses, reasons, root):
    folder, c = os.path.dirname(path), run["concept"]
    order = {"new": 0, "saved": 1, "seen": 2, "passed": 3}
    fit = {"proves": 0, "scene": 1}
    sections = ""
    for key, label in shots.items():
        rows = sorted((r for r in run["results"] if r["shot"] == key and r.get("fit") != "off"), key=lambda r: (order[r["state"]], fit.get(r.get("fit"), 2), r["status"] != "use", r["n"]))
        tried = sorted({s["term"] for s in run["searches"] if s["shot"] == key})
        lede = f"{len(rows)} shown. Searched: {', '.join(tried) or 'by hand'}" if rows else f"Nothing on topic. Tried: {', '.join(tried) or 'no terms'}"
        sections += f'<section class="shot"><h2>{label}</h2><p class="lede">{esc(lede)}</p><div class="grid">' \
                    + "".join(card(r, folder, reasons) for r in rows) + "</div></section>"

    off = sorted((r for r in run["results"] if r.get("fit") == "off"), key=lambda r: r["n"])
    if off:
        sections += '<section class="shot"><h2>Off topic</h2><p class="lede">Kept here so you can check. You can still save any of them.</p>' \
                    '<div class="grid">' + "".join(card(r, folder, reasons) for r in off) + "</div></section>"

    def pick(name, label, options):
        return f'<label>{label} <select id="{name}"><option value="">All</option>' + "".join(
            f'<option value="{esc(v)}">{esc(t)}</option>' for v, t in options) + "</select></label>"

    left = f"<p class=\"small\">Not finished. {len(run['todo'])} searches are left.</p>" if run.get("todo") else ""
    empty = f" Still empty: {', '.join(ready['empty'])}." if ready["empty"] else ""
    thumbs = "Thumbnail images: " + ", ".join(f"No. {n}" for n in ready["thumbs"]) + "." if ready["thumbs"] else "No thumbnail image marked yet."
    problems = [p for p in run["problems"] if "nothing found" not in p]
    page = f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(run['episode'])}: picture board</title><style>{COLORS}{CSS}</style></head><body>
<header>{logo(root, 'white')}<div><h1>{esc(run['episode'])}</h1><p>{esc(c.get('story') or c.get('fact', ''))}</p><p class="small">{esc(run['playlist'])}, searched {esc(run['at'][:10])}</p>{left}</div></header>
<div class="ready"><strong>{esc(ready['call'])}.</strong> {ready['filled']} of 8 shot types filled.{esc(empty)} {esc(thumbs)} {esc(ready['assets'])}</div>
<main><div class="tools">{pick('use', 'Suggested use', [(u, u) for u in uses])}{pick('rights', 'Rights', MARKS.items())}{pick('state', 'Status', STATES.items())}{pick('fit', 'Relevance', FITS.items())}{pick('type', 'Asset type', [(t, t) for t in sorted({r.get('type') for r in run['results'] if r.get('type')})])}</div>
{sections}<section><h2>Search stats</h2><p class="lede">{"This is an early run, so the sample is small. " if stats['runs'] < 5 else ""}The same numbers are in the two spreadsheet files in Search history.</p>
{table('Search terms', stats['terms'])}{table('Keywords', stats['keywords'])}{table('Added words', stats['added'])}{table('Filters', stats['filters'])}{table('Archives', stats['archives'])}
{counts('Left off the board', stats['removed'])}{counts('Passed on for', stats['passed'])}
{'<h3>Problems</h3><ul>' + ''.join(f'<li>{esc(p)}</li>' for p in problems) + '</ul>' if problems else ''}</section></main>
<div class="bar"><output aria-live="polite">Tick the ones to save, then copy your choices.</output><button id="copy">Copy my choices</button></div>
<script>{JS}</script></body></html>"""
    with open(path, "w", encoding="utf-8") as f:
        f.write(page)
