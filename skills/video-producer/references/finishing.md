# Music, thumbnails and publishing

Read this before steps 4 to 6.

## Music
Robyn downloads tracks, usually from YouTube Audio Library, into `~/Desktop/Yesterdays Everything/Music/`. Never download, buy or generate one. Each track needs an entry in the `rights.json` in that folder:

```json
[{"file": "<file name>.mp3", "title": "<track title>", "creator": "<artist>", "collection": "YouTube Audio Library", "source_url": "https://...", "rights_statement": "YouTube Audio Library License", "date_retrieved": "<date>", "ai_generated": false, "confirmed_by_user": false}]
```

Copy the license from the track's page word for word. If Robyn didn't give it to you, ask. `videos music <slug>` lists what can be used and what can't yet.

Then write where each track starts, by script line, and save it with `videos music <slug> --cues <file>`:

```json
[{"line": 1, "track": "<first track>.mp3", "why": "<why it suits this part>"},
 {"line": 48, "track": null, "why": "<why this part is better quiet>"},
 {"line": 60, "track": "<second track>.mp3", "why": "<how the story turns here>"}]
```

A track plays until the next cue. It starts with any cards that lead into its line. `null` stops it when that line begins, so a quiet b-roll section just before it still has music. Shorts need their own cues. No cues means no music, and that's fine when there are no quiet b-roll sections.

## Thumbnails
Write three options and run `videos thumbs <slug> --options <file>`:

```json
[{"asset": 4, "small": "<READS FIRST>", "word": "<BIG WORD>", "photoY": 0.3, "why": "<what it promises>"},
 {"asset": 9, "word": "<WORD>", "small": "<READS SECOND>", "cutout": true, "why": "<what it promises>"},
 {"asset": 12, "word": "<BIG WORD>", "why": "<what it promises>"}]
```

- `photoY` picks the part of the photo to keep: 0 is the top, 1 the bottom. `cutout` is for an object with a clear background.
- With a photo, `small` sits at the top, so it reads first. With a cutout it sits under `word`, so it reads second. Say both out loud in that order.
- A cutout covers the end of a long word. Keep that word to six letters or fewer.
- Every claim has to be true in the script. Don't tease something the video doesn't show.

Open all three and look at the page before showing Robyn.

## The publishing list
Write the details file and run `videos package <slug> --details <file>`:

```json
{"next": "The title of one video to watch after this, or None yet", "question": "A real question for the pinned comment", "shorts": {"Short 1": "Its title", "Short 2": "Its title"}}
```

Load `robyn-voice` first. It writes `metadata.json`, `description.txt` with real chapter times, and `publish.md`, a list for upload day. Anything it says to do first has to be done before Robyn can approve. Wording problems in the description go to `concept-collector`.

## Robyn's final look
Give Robyn the video, each Short, the thumbnails page and `publish.md`, with this list:

1. Watch it on a phone with the sound off. Does it still make sense?
2. Watch it on a TV. Is every word easy to read?
3. Listen once without looking. Any wrong names or odd pauses?
4. Where did you get bored?

If Robyn names a slow spot, fix the shots there. That means a new storyboard approval and a new build of that part.

## From the playbook
"The YouTube producer's playbook" is what Robyn shared on January 1, 2027. The parts on titles, pace and pictures are in `storyboard-producer`. **YouTube rule** means it's on YouTube's own help pages. Check those again before a big upload. The rest is craft advice.

### Sound
- Music sits about 20 dB under the voice, and comes up between parts. That's done for you.
- Change the track when the story turns. One loop for ten minutes tires people out.
- It drops out for any shot with a `beat`, so save that for the line that matters most.
- The finished mix is -14 LUFS. That's common practice, not a YouTube rule.

### Thumbnails
- One subject, one feeling, one clear background. Four words at most.
- Don't repeat the title. The picture asks and the title frames.
- Look at it at phone size and in gray. Nothing important goes in the bottom right corner, where YouTube puts the running time.

### Description and publishing
- The first two lines say what the viewer gets.
- YouTube rule: chapters start at 0:00, with at least three, each 10 seconds or longer.
- YouTube rule: mid-roll ads need a video of 8 minutes or more, and breaks at natural pauses are more likely to get an ad.
- YouTube rule: the altered content setting is for realistic scenes that didn't happen or real people doing things they didn't. A clone of your own voice doesn't need it.
- Point to one next video. Ask one real question in the pinned comment.
