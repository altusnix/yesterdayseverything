# Sources and rights

## Automatic sources
The script searches these. Names in code style go in a term's `archives` list.

| Archive | Good for | Notes |
| --- | --- | --- |
| `loc` | Photos, maps, catalogs, early films | No key. Film comes from the National Screening Room. 20 searches a minute, and going over blocks you for an hour. The script paces itself |
| `newspapers` | Chronicling America headlines and pages | Runs through the Library of Congress, so it shares that limit |
| `nasa` | Apollo 1, satellite views | Each item is marked "check first", because NASA's search gives no rights line |
| `smithsonian` | Objects for thumbnails | CC0 only. Uses `DATA_GOV_API_KEY`, or a slow shared demo key without it |
| `commons` | Wide mix, good for Ponzi. Also vector graphics and sounds | Rights differ by file |
| `nara` | National Archives photos, maps, film and recordings | Needs a free `NARA_API_KEY`. The key allows 10,000 calls a month. "Unrestricted" items are free to use. Others are "check first" |
| `prelinger` | Industrial and home films | Only films with a license on their page |
| `newsreels` | Universal Newsreels, 1929 to 1967 | Universal gave the copyright to the US government. Some reels hold other people's material, so each is "check first" |
| `dpla` | Local libraries, museums and archives across the US | Needs a free `DPLA_API_KEY`. Often gives only a preview, and the full file is on the holding library's page |
| `dvids` | Coast Guard and military photos and film | Needs a free `DVIDS_API_KEY`. Each item is "check first". Public domain unless its page says otherwise, but not "Courtesy" items. Never use one to suggest the military endorses the channel |
| `pixabay` | Modern filler photos and clips, and vector graphics | Needs a free `PIXABAY_API_KEY`. Photos and clips run unless filler is turned off. Graphics always run. Each item is "check first", because some are AI-made. Never pass one off as history |

A source without its key is skipped with a "NO KEY" note. Tell the user which one and where to get it: DPLA by running `curl -XPOST https://api.dp.la/v2/api_key/THEIR_EMAIL` themselves, DVIDS at https://api.dvidshub.net/docs, Pixabay at https://pixabay.com/api/docs/ while signed in, the National Archives by emailing Catalog_API@nara.gov. The key goes in `.env` in the project folder. Never ask them to paste a key in the chat. Until then, search them through the web, as in the guided list.

## Guided sources
Search the web with the site named, open the item's own page, then add it with the script's `add` command. Never add something from a search result alone.

| Archive | Search | Good for |
| --- | --- | --- |
| NOAA, NTSB, Coast Guard, Reclamation, Army Corps, Park Service | `site:noaa.gov`, `site:ntsb.gov`, `site:uscg.mil`, `site:usbr.gov`, `site:usace.army.mil`, `site:nps.gov` | Reports, charts, ships, dams. Some hold contractor or donated photos |
| National Archives, without a key | `site:catalog.archives.gov` | Federal photos, film, records |
| DVIDS, without a key | `site:dvidshub.net` | Coast Guard and military footage |
| USGS topoView | `site:ngmdb.usgs.gov` | Old maps of towns, shorelines, mines |
| Google Patents | `site:patents.google.com` | Patent drawings |
| HathiTrust | `site:hathitrust.org` | Scanned catalogs, reports. Full view only |
| Flickr Commons | `site:flickr.com/commons` | "No known restrictions" is not a guarantee |
| DPLA, without a key | `site:dp.la` | A pointer to other libraries. Judge the holding library's page |
| Michigan digital newspapers | `site:digmichnews.cmich.edu` | Local headlines, by title |
| Detroit Public Library, Reuther Library, Archives of Michigan, Bentley, Alpena | `site:digitalcollections.detroitpubliclibrary.org`, `site:reuther.wayne.edu`, `site:michiganology.org`, `site:bentley.umich.edu` | Leads for the permission list. Expect to ask or pay |
| Pexels, Coverr, Mixkit | `site:pexels.com`, `site:coverr.co`, `site:mixkit.co` | Filler only. Pexels no longer gives out keys. Give the user the links, let them download, then use `add` and `save --from`. Never sign in to their account |

Prelinger films already tested as public domain: Detroit: City on the Move (1965), Detroit News Newsreel (1917), Our Home Town: Levittown, Pa. (1954), Iron Country (1952). Skip the home movies of the Mackinac Bridge under construction and the Soo Locks. They show no license.

### Graphics, icons and sounds
| Source | Use it for | Rules |
| --- | --- | --- |
| Hugeicons | Icons | Free set only, under the MIT License. Commercial use allowed, no credit needed on screen |
| Storyset | Illustrations | Free, but you must credit Storyset |
| Vecteezy, Videezy | Vectors, clips | Free License items only. Credit required, and Vecteezy limits free video projects to a $1,000 budget. Skip Pro and Editorial Use Only. "Check first" every time |
| Mixkit | Clips, sound effects | Read the license on the item's page. Skip items marked restricted |
| YouTube Audio Library | Sound effects, music | The user downloads these in YouTube Studio. Some need credit |
| Freesound | Sound effects | CC0 or CC BY only |
| Storyblocks, Envato Elements | Clips, sounds, graphics | Paid plans. Only if the user already has one. Never suggest starting one. They download, then use `add` and `save --from`, and note the plan in `rights` |

For all of these, give the user links and let them download. A modern sound or graphic isn't history, so never present one as an original recording or a period drawing.

### Leave out
- **C-SPAN:** only House and Senate floor video is public domain. Its other video needs a license for a channel that earns money. It's also mostly living people. For older federal film, use the National Archives.
- **BBC Sound Effects:** free for noncommercial use only.

## Rights marks

| Mark | Means |
| --- | --- |
| **Use** | Public domain, CC0 or no known restrictions, in the archive's own words |
| **Check first** | A commercial license that needs credit, unclear wording, or a recognizable person. Ask the user before saving |
| **Skip** | NC, ND, editorial only, rights unknown with no other basis, news and broadcast clips |

- US date rule: work published before 1931 is public domain in 2026. The year moves up each January 1, and the script works it out. It goes by publication, not the date a photo was taken, so a date alone never earns "Use".
- Pictures of people who have died are fine when the rights are clear. A living person with a public role in the story is "check first". Leave out living private people, including children, relatives and bystanders, unless the user says yes to that picture. The script can't see faces, so check the picture.
- Theater newsreels are fine when their rights are. Television news and broadcast clips are not.
- Save the link, collection, exact rights wording, date and creator for every asset.
