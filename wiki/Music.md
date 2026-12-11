# Music

MNH plays music in voice channels: SoundCloud, internet radio, direct audio links, and searches. Everyone in the voice channel hears the same thing, with a shared queue.

## Playing something

Join a voice channel, then:

```
/play song:https://soundcloud.com/artist/track
/play song:lofi hip hop          ← searches, with suggestions as you type
/play song:https://example.com/song.mp3
/play song:<a playlist link>     ← adds the whole playlist
/play song:… next:true           ← goes to the front of the queue
/radio station:SomaFM Groove Salad
```

MNH joins your channel and posts a **Now playing** card with buttons each time a song starts.

## What it can play

| Source | Notes |
| --- | --- |
| **SoundCloud** | Tracks, sets and playlists. Searches use SoundCloud unless YouTube is on. |
| **Internet radio** | `/radio` presets (below), or any stream link (Icecast, Shoutcast, `.mp3`/`.aac`/`.ogg` streams). Plays until you stop it. |
| **Audio files** | Direct links to `.mp3`, `.ogg`, `.opus`, `.flac`, `.wav`, `.m4a` and similar. |
| **Other sites** | Many other pages that [yt-dlp](https://github.com/yt-dlp/yt-dlp) understands (Bandcamp, for example). |
| **YouTube** | **Off** unless the bot owner turns it on. See below. |

### Radio presets

| Station | Style |
| --- | --- |
| SomaFM Groove Salad | ambient, downtempo |
| SomaFM DEF CON Radio | electronic |
| SomaFM Lush | vocal chill |
| SomaFM Synphaera | space music |
| SomaFM Drone Zone | ambient |
| SomaFM Christmas Lounge | festive |

[SomaFM](https://somafm.com) is listener-supported, ad-free radio: consider donating if you enjoy it.

## Controls

| Button | Command | What it does |
| --- | --- | --- |
| ⏸️ / ▶️ | `/pause` · `/resume` | Pause and carry on |
| ⏭️ | `/skip` | Next song (`/skip to:5` jumps to number 5 in the queue) |
| 🔁 | `/loop` | Button cycles: off → whole queue → this song → off |
| 🔀 | `/shuffle` | Shuffle what's left |
| ⏹️ | `/stop` | Stop and clear the queue |
| | `/volume percent:80` | 0–150 %. Starts at 60 %. |
| | `/queue` · `/nowplaying` | See what's on and what's next |
| | `/remove place:3` | Take one song out of the queue |
| | `/leave` | MNH leaves the channel |

You must be in the **same voice channel** as MNH to control it.

## DJ role

```
/setup music dj-role:@DJ
```

With a DJ role set, skipping, stopping, pausing, volume, loop, shuffle and removing need **one** of:

- the DJ role,
- **Manage Server**,
- being the person who asked for the song that's playing,
- being the only person in the channel with MNH.

Anyone can still `/play`, `/radio`, `/queue` and `/nowplaying`.

## Leaving on its own

- When the queue runs out, MNH waits **3 minutes**, then leaves.
- If everyone leaves the voice channel, MNH stops after **1 minute**.
- If someone disconnects MNH, the queue is cleared.

## Limits

These are set by whoever runs the bot (see [[Configuration]]):

| | Default |
| --- | --- |
| Songs in the queue | 200 |
| Longest song | 30 minutes (live streams and radio have no limit) |

## About YouTube

YouTube's terms of service don't allow bots to play its audio, and YouTube often blocks them. So:

- YouTube is **off** by default. YouTube links get a polite "switched off" message, and searches use SoundCloud.
- The person running MNH can set `MUSIC_YOUTUBE=true`. That's their decision and their responsibility.
- Even then, each server can turn it off: `/setup music youtube:false` (and back on with `youtube:true`).

## If it doesn't work

| Problem | Fix |
| --- | --- |
| *I need Connect and Speak in …* | Give MNH those permissions in that voice channel. |
| *I'm already playing in …* | MNH is in one channel per server. Join that one, or `/leave` it first. |
| *YouTube is blocking the bot right now* | Use SoundCloud, radio or a direct link. |
| *That's longer than 30 minutes* | The song is over the bot's length limit. |
| *yt-dlp is not installed* | The bot owner needs to install yt-dlp (the Docker image has it). |
| Plays but nobody hears it | Check MNH isn't server-muted, and the volume isn't 0. |
| Stutters | The bot's server may be short of CPU or bandwidth. Radio needs about 128 kbit/s per server playing. |

Voice uses Discord's end-to-end encryption for voice (DAVE), through `@discordjs/voice` and `@snazzah/davey`.
