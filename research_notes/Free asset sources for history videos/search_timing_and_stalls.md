# Search timing and stalls: when to run asset-collector, and how to stop it hanging

Checked 2026-12-30. All times are America/Detroit unless marked. Labels used below:
- **Published**: the site says it.
- **Own data**: from Robyn's run files or the script.
- **Inference**: my reasoning. Not something a site says.
- **Search extract**: I read the page's text through a search result, not the page itself. Library of Congress pages were not opened, on instruction.

**Short answer**
- No archive I could read publishes busy hours or asks for off-peak use. Only Wikimedia has hour-by-hour evidence, and the clearest figures are from 2011.
- Best general window: **1 to 5 am, Tuesday to Friday** (inference). Easier option while the Mac is awake: **start after 9 pm** (weaker inference). For Wikimedia Commons, avoid **11 am to 5 pm**.
- Timing can only help with "busy" stalls: Commons search errors, and Library of Congress 503s, timeouts and lowered limits. It won't fix the Smithsonian 403s, missing keys, rate-limit blocks, monthly quotas or bot protection.
- Changing the script will help more than changing the hour. The worst risk is in the Library of Congress handling: a retry during a block restarts the block.

## 1. What do the archives publish about peak hours, limits, maintenance and blocks?

### Takeaway
They publish rate limits and retry rules, not quiet hours. The Library of Congress is the strictest, and it says its limits can drop when traffic is heavy.

### Cited Findings

**Sources the script already uses**

| Source | Limit and block | Busy-hour or maintenance guidance |
|---|---|---|
| Library of Congress and Chronicling America | 20 requests a minute, then a 1-hour block (search extract) — [LoC limits](https://www.loc.gov/apis/json-and-yaml/working-within-limits/) | No hours given. "Rate limits may decrease" under heavy traffic, with 429s or CAPTCHA pages below the listed rate. |
| Smithsonian (api.data.gov) | Own key: 1,000 an hour, rolling. DEMO_KEY: 30 an hour and 50 a day per IP. Going over returns 429, and the block lifts after an hour — [api.data.gov manual](https://api.data.gov/docs/developer-manual/) | None on that page |
| Wikimedia Commons API | Unauthenticated: 1 request at a time, under 5 a second. If a request takes over 1 second, wait 5 seconds. Obey Retry-After — [Robot policy](https://wikitech.wikimedia.org/wiki/Robot_policy) | No hours given |
| Commons image files | At most 2 at once and 25 Mbps — [Robot policy](https://wikitech.wikimedia.org/wiki/Robot_policy) | No hours given |
| National Archives | 10,000 queries a month by default. Over that, the key is blocked until the 1st of the next month — [NARA API help](https://www.archives.gov/research/catalog/help/api) | None on that page |
| Internet Archive (Prelinger, newsreels) | No number. Honor 429 and Retry-After, use exponential backoff, cache, and send a descriptive User-Agent — [IA bots page](https://archive.org/developers/bots.html) | No hours given |
| Pixabay | 100 requests per 60 seconds per key. Responses must be cached for 24 hours — [Pixabay API](https://pixabay.com/api/docs/) | None on that page |
| DVIDS | Main docs page lists no limit — [DVIDS docs](https://api.dvidshub.net/docs) | None on that page |

More on the Library of Congress (all search extracts):
- The block countdown resets each time a request is made during the block — [LoC limits](https://www.loc.gov/apis/json-and-yaml/working-within-limits/)
- The same page lists 30 a minute with a 72-hour block under "Search/Retrieval via URL" — [LoC limits](https://www.loc.gov/apis/json-and-yaml/working-within-limits/). The extract didn't show clearly what each row covers.
- An older legal page recommends no more than 10 requests a minute — [LoC legal](https://lcweb2.loc.gov/legal)

More on Wikimedia:
- New global API limits started in March 2026 and tightened from late April — [Wikitech-l](https://lists.wikimedia.org/hyperkitty/list/wikitech-l@lists.wikimedia.org/thread/GBFZTN3A233IR6F4HEENCIUCVI2ZH6YB/) (search extract)
- The limits page gives 200 requests a minute for bots with a compliant User-Agent — [Rate limits](https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits). A talk-page comment from April reported still being held to 500 an hour — [Talk page](https://www.mediawiki.org/wiki/Talk:Wikimedia_APIs/Rate_limits). Both are search extracts, and the conflict is unresolved.
- Etiquette: send requests one after another, back off exponentially, and use `maxlag` for jobs where nobody is waiting. The User-Agent format includes contact information — [API:Etiquette](https://www.mediawiki.org/wiki/API:Etiquette)
- "Search is currently too busy" has its own API error code, `cirrussearch-too-busy-error` — [T422742](https://phabricator.wikimedia.org/T422742) (search extract)
- Direct links to non-standard thumbnail widths are refused. Requests made through the imageinfo API are rounded up to a standard size — [Common thumbnail sizes](https://www.mediawiki.org/wiki/Common_thumbnail_sizes) (search extract). The script uses imageinfo, so it should be fine.

**Likely additions**

| Source | Limit | Status |
|---|---|---|
| Openverse | Anonymous: 20 a minute and 200 a day. Signed in: about 100 a minute and 10,000 a day — [issue 5315](https://github.com/WordPress/openverse/issues/5315), [issue 5613](https://github.com/WordPress/openverse/issues/5613) | Search extract. The official docs page came back empty. |
| Europeana | "A reasonable number of concurrent requests"; keys can be blocked — [Fair use policy](https://europeana.atlassian.net/wiki/spaces/EF/pages/2704146433). An old staff post says 120 per 10 seconds — [forum](https://groups.google.com/g/europeanaapi/c/dnjJBzWaQQU) | Policy opened. Forum figure is a search extract. |
| Trove | 200 calls a minute with a key, 10 without — [technical guide](https://trove.nla.gov.au/about/create-something/using-api/v3/api-technical-guide), [using the API](https://trove.nla.gov.au/about/create-something/using-api). Commercial use needs permission — [terms](https://trove.nla.gov.au/about/create-something/using-api/trove-api-terms-use) | Search extract. My one page request got HTTP 429. |
| The Met | 80 requests a second, no key. The old `/public/collection/v1/search` was due to stop on October 1, 2026, so build on `/v1.1/search` — [Met API](https://metmuseum.github.io/) | Opened |
| Art Institute of Chicago | 60 a minute per IP, according to third parties — [apis.io](https://apis.io/apis/art-institute-of-chicago/art-institute-of-chicago-artworks-api/) | Official docs returned 403. Unverified. |
| Pexels | 200 an hour and 20,000 a month — [Pexels API](https://www.pexels.com/api/documentation/) | Opened |
| GBIF | No fixed number. Searches may be limited "depending on our server load" — [GBIF API](https://techdocs.gbif.org/en/openapi/) | Opened |
| Iconify | Limits exist but aren't numbered. Uses beyond loading icons shouldn't be overdone — [Iconify API](https://iconify.design/docs/api/) | Opened |
| Gallica | No published limit found | Gap |

### Inferences
- LoC and GBIF are the two whose own wording ties limits to load, so a quiet hour could help there. Neither says when that is.
- "Search/Retrieval via URL" is probably SRU, a separate catalog protocol the script doesn't use. That would leave the 20-a-minute tier as the one that matters.
- For Pexels, NARA, Openverse and the Smithsonian, the quota decides how much you can run. The hour doesn't.

### Gaps
- DPLA: its policy page returned 403, and I found no published limit.
- NASA images: I didn't find or open a limits page.
- LoC's limits table should be read in a browser once to confirm which row covers search, item pages, Chronicling America and images.
- NARA's page, as summarized to me, also says not to cache or store API content. Confirm the wording before caching NARA results.

## 2. Is there real evidence about busy hours?

### Takeaway
Only for Wikimedia, and it's partly old. The documented Internet Archive and Library of Congress outages came from traffic floods or planned power work, which no daily schedule avoids.

### Cited Findings
- Wikimedia, 2011: requests peaked around 16:00 to 21:00 UTC and were lowest around 06:00 UTC — [Wikimedia post-mortem](https://diff.wikimedia.org/2011/02/09/post-mortem-on-last-nights-1-17-deployment-attempts/) (search extract). That is a peak of 11 am to 4 pm EST (noon to 5 pm EDT) and a low near 1 am EST (2 am EDT).
- Wikimedia, 2025: an incident report says the daily global peak is usually in the European early evening — [Wikitech incident](https://wikitech.wikimedia.org/wiki/Incidents/2025-05-08_Papal_announcement_traffic_surge) (search extract). That is roughly late morning to early afternoon in Detroit.
- Readers of English Wikipedia, March 2021: lowest around 4 to 5 am and highest around 9 pm, in each reader's local time — [arXiv 2305.09497](https://arxiv.org/pdf/2305.09497) (search extract)
- One Wikimedia search overload, 2020: "too busy" rejections ran from 16:44 to 17:08 UTC after search traffic roughly doubled. The cause wasn't identified — [T262694](https://phabricator.wikimedia.org/T262694). It shows a spike can last about 25 minutes, but it's one event.
- Internet Archive, May 2023: tens of thousands of requests a second from 64 cloud machines took the site down for about an hour, twice, on a holiday-weekend Sunday — [IA blog](https://blog.archive.org/2023/05/29/let-us-serve-you-but-dont-bring-us-down/)
- Internet Archive, September 2026: automated traffic led to new protections on the Wayback Machine, which sometimes block real people with a 429 — [IA blog](https://blog.archive.org/2026/09/15/an-update-on-wayback-machine-access/)
- Library of Congress planned outages have fallen on weekends: August 22 to 24, 2014 — [UT Libraries](https://old.lib.utk.edu/tndp/2014/08/19/library-congress-websites-offline); and Friday evening through Sunday, August 9 to 11, 2019 — [LoC notice](https://www.loc.gov/item/prn-19-a03/library-websites-down-august-9-11/2019-08-01/) (search extracts)
- A developer's November 2026 log shows loc.gov search answering 429 on the first request of a run — [issue 5093](https://github.com/wdhunter465/next-starter-template/issues/5093). It came from shared cloud machines, with no time or headers recorded, so it may not apply to a home connection.

### Inferences: suggested windows

| Sources | Try | Avoid | Strength |
|---|---|---|---|
| Wikimedia Commons | 1 to 5 am | 11 am to 5 pm | Moderate. The pattern is published but old. |
| LoC, Chronicling America, Smithsonian, NARA, DPLA, DVIDS, NASA | 1 to 5 am, weekdays | US office hours | Weak. Assumes mostly US users. |
| Internet Archive | 1 to 5 am | No evidence | Weak |
| Europeana, Gallica | 6 pm to midnight (midnight to 6 am in Paris) | 3 to 11 am, their working day | Weak. Local-night assumption only. |
| Trove | 10 am to 2 pm (overnight in Canberra all year) | 5 pm to 1 am in winter, 7 pm to 3 am in summer | Weak. Local-night assumption only. |
| Pixabay, Pexels, Openverse, Met, Art Institute, Iconify, GBIF | Any time | None found | No evidence |

- Weeknights are a safer bet than weekends for the Library of Congress, because its known planned outages were on weekends. Two events is thin support.
- 1 to 5 am here is morning in Europe, so run European sources separately in the evening.

### Gaps
- No busy-hour evidence found for LoC, Smithsonian, NARA, DPLA, DVIDS, NASA, Internet Archive, Pixabay or any of the additions except Wikimedia.
- I found no notice of planned LoC maintenance in 2026. That isn't proof there is none.

## 3. What does Robyn's own history show?

### Takeaway
There are only two runs, both on weekday afternoons, so the history can't show a best hour or weekday. It does show that the same two problems came back both times: Commons "too busy" and Smithsonian 403.

### Cited Findings
Own data, read from `/Users/snowkitten/Desktop/Yesterdays Everything/Playlists Assets/Search history/` (`searches.csv`, `history.json` and both `run.json` files). The second run finished while I was working. I didn't start it.

| | Thu Dec 24 | Wed Dec 30 |
|---|---|---|
| Start | 3:53 pm | 5:14 pm |
| Automatic part took | about 22 minutes | about 7 minutes |
| Automatic searches that finished | 24 | 17 |
| Automatic searches that failed | 6 | 4 |
| Finished with zero results | 5 (all newspapers) | 1 (LoC) |

Failures by archive, both runs together (10 of 51 searches):

| Archive | Failed / tried | Error |
|---|---|---|
| Smithsonian | 4 / 4 | HTTP 403 |
| Wikimedia Commons | 4 / 6 | "Search is currently too busy" |
| Library of Congress | 1 / 16 | HTTP 503 |
| Chronicling America | 1 / 8 | Timed out after 60 seconds with nothing received |
| Pixabay, NARA, Prelinger, newsreels | 0 / 17 | None |

- On December 24, the first saved picture came 2 minutes 49 seconds after the start.
- Every result with a preview link got its preview, so preview downloads weren't a problem.
- `searches.csv` has dates but no times, and leaves failed searches out. In `run.json`, every automatic search carries the run's start time. Failures are only text lines under `problems`.

### Inferences
- The Smithsonian 403 is very unlikely to be a busy-hour problem. It happened every time, and api.data.gov uses 429 for going over its limit. A key or access problem, or bot protection, is more likely.
- Commons failed at about 9 pm and 10 pm UTC. The first run began at the end of the old published peak. Two runs can't confirm a link.
- On December 24, one LoC search and six item pages should take about 20 to 25 seconds at the script's pace. The wait for the first picture was much longer, so most of it was probably slow answers, not pacing.
- The two runs used different plans and different versions of the script, so 22 against 7 minutes doesn't prove that one time is better.
- The newspaper zeros are more likely a search-term or date-coverage result than a stall, since the script reports errors separately.

### Gaps
- No runs in the morning, at night or on a weekend, and no per-request times.
- The exact reason for the Smithsonian 403. The script keeps only the status code. I didn't check `.env`, so I don't know whether a key is set.

## 4. How does the script pace, time out and retry today, and what should change?

### Takeaway
Pacing is sound within one run, and busy errors sent as HTTP 200 are already caught. The gaps are what happens after a block, runs that lose everything if cut off, and no timing log. Fix those before scheduling anything overnight.

### Cited Findings
Own data, from `/Users/snowkitten/IdeaProjects/Yesterdays Everything/skills/asset-collector/scripts/archives.py` and `collect.py`, as they stood on December 30:

| Area | Today |
|---|---|
| Pacing | One request at a time. LoC and Chronicling America share a 3.3-second gap (about 18 a minute). Commons, Smithsonian, NARA, IA and Pixabay: 1 second. NASA, DPLA and DVIDS: 0.5. Previews: 0.15. |
| Memory of pacing | Held in memory, so each new command starts fresh |
| Timeouts | 60 seconds a request, 25 for previews, 1,500 for full files. No separate connection timeout. |
| Dropped connection | Waits 5 seconds and retries once. A timeout (curl error 28) isn't retried. |
| 429, 502, 503, 504 | Retries once after Retry-After, or after 10 seconds if there isn't one. Gives up if asked to wait over 90 seconds. Only reads Retry-After as a number, not a date. |
| Busy errors inside HTTP 200 | Caught in `fetch_json`. Waits 10 seconds, retries once, then counts as a failure. |
| HTML or CAPTCHA page | Counted as a failure, with no retry |
| Repeated failures | After two failures in a row, that archive is skipped for the rest of the run. `loc` and `newspapers` are counted separately. |
| Saving | Previews save as they arrive. `run.json`, `history.json` and the board save only at the end, so a cut-off run loses its results. |
| Repeat searches | A finished search is skipped for 30 days. Responses aren't cached. |

### Inferences: changes, most useful first

1. **Treat a Library of Congress block as a full stop.** On a 429 or CAPTCHA page, stop `loc` and `newspapers` together, save a "don't call before" time at least an hour ahead, and make no retry. Today a 429 without a long Retry-After is retried after about 10 seconds, and later terms keep calling until each name has failed twice. By LoC's published rule, each of those calls restarts the hour.
2. **Save after every search and allow resuming.** Write `run.json` and history as each search ends, and add a way to continue a run. This matters most for overnight runs.
3. **Put busy searches at the back of the queue.** For Commons "too busy", 503s and timeouts, move on and retry near the end, about 5, 15 and 30 minutes later. A 10-second retry is too short if a spike lasts 25 minutes, and two failures now drop Commons for the whole run.
4. **Log every request.** Record host, start time, seconds taken, status, Retry-After and the first line of any error. This explains the Smithsonian 403 and, after a few weeks, shows Robyn's real best hours.
5. **Back off properly.** Double the wait each time, add a random amount, set a limit, read both Retry-After formats, and never call sooner than asked.
6. **Pace by host and remember it between commands.** Slow LoC to 4 to 5 seconds (12 to 15 a minute) for headroom when its limit drops. For Commons, wait 5 seconds after any answer that took over a second, as its policy asks.
7. **Shorten the wait for dead connections.** Add a 10-second connection timeout and keep 60 seconds for slow answers.
8. **Run different hosts side by side, one request at a time per host.** A stalled LoC would no longer hold up Pixabay. LoC still sets the minimum run time. The pacing code needs a lock first.
9. **Cache where the terms allow it.** LoC item pages are the best target. Pixabay requires 24 hours. Trove allows up to 30 days in limited cases — [Trove terms](https://trove.nla.gov.au/about/create-something/using-api/trove-api-terms-use) (search extract). Leave NARA out until its wording is confirmed.
10. **Schedule overnight last.** It moves the run to a quieter hour but fixes none of the above.

Smaller points:
- `maxlag` is polite for unattended Commons jobs. It measures database lag, so it probably won't prevent the search "too busy" error.
- The User-Agent `archive-asset-collector/1.0` has no contact. Wikimedia's format asks for one. Which address or page to use is Robyn's decision.

**Overnight runs and the Mac**
- Own data (`pmset`): on power, this Mac is set not to sleep on its own. On battery, it sleeps after 1 minute idle. An overnight run needs the charger.
- `caffeinate -i <command>` keeps the Mac from idle sleep until the command ends. This is from the manual page on this Mac.
- If the Mac is asleep at the set time, a `launchd` job runs when it wakes — [Apple guide](https://developer.apple.com/library/prerelease/content/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/ScheduledJobs.html). If it's off, the job doesn't run at the next start-up — [Apple forum](https://developer.apple.com/forums/thread/52369) (both search extracts). A missed 1 am run could therefore start at 9 am, so the job should check the time first.
- If the Mac sleeps mid-run, expect connections to drop. With today's script that can cost the whole run.

**What time of day can and can't fix**

| Stall | Will a quieter hour help? | What does |
|---|---|---|
| Commons "too busy" | Probably | Later retries, 1 to 5 am |
| LoC 503 or timeout | Possibly | Later retries, slower pace |
| LoC 429 or CAPTCHA | It lowers the odds. It won't end a block. | Full stop for at least an hour |
| Smithsonian 403 | No | Find the cause, check the key |
| DPLA, DVIDS "isn't connected" | No | Add the free key |
| NARA, Pexels, Openverse quota | No | Fewer calls, wait for the reset |
| Internet Archive 429 | Unknown | Honor Retry-After, contact them if blocked |
| Planned outage | No | Try another day |

### Gaps
- I didn't test any of these changes, and the retry times are my suggestions, not published figures.
- Closed-lid behavior wasn't confirmed. Test one night with the lid open and the charger in.
- LoC preview and full-size files come from `tile.loc.gov` without the LoC gap. I couldn't confirm which limit applies there.

**Request log for this research:** no requests to the Library of Congress and no API searches. Documentation pages only, one request per host, except `blog.archive.org`, where I opened two posts. Refused or empty: DPLA and Art Institute (403), Trove (429), Openverse (empty page), NCBI (CAPTCHA, not used).
