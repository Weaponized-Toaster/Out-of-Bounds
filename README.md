# The Backrooms: Out of Bounds

A Backrooms addon for **Minecraft: Bedrock Edition**, built one level at a time.

![Yellow wallpaper, a doorway, and more yellow rooms behind it](tools/icons/photo_full.png)

Level 0 is available now: an endless maze of yellow rooms that rearranges itself when you are not looking. More levels are on the way.

**[Download on CurseForge](https://www.curseforge.com/minecraft-bedrock/addons/the-backrooms-out-of-bounds)** | **[Read the wiki](https://weaponized-toaster.github.io/Out-of-Bounds/)**

- Needs Minecraft Bedrock **1.26.60 or newer**, with no experimental features
- Best with **Vibrant Visuals**

**Warning:** contains flickering lights, sudden darkness, falling, and a high pitched ringing sound.

## What's in this repository

| Folder | What it is |
| --- | --- |
| `BP` | Behavior pack. The maze is in `scripts/layout.js`, and everything that happens in it is in `scripts/main.js` |
| `RP` | Resource pack: textures, models, sounds and lighting |
| `tools` | Python scripts that make the textures, blocks and sounds, and install or package the addon |
| `tests` | Tests that run the addon's real scripts against a small imitation of the game |
| `wiki` | The text of the wiki's pages. `python tools/wiki.py` turns it into the website |
| `docs` | The finished wiki website |
| `post` | Screenshots and the text for posting the addon |

## Building it

You need Python with NumPy, Pillow and Numba, FFmpeg, and Node.js.

```
npm install
python tools/make_assets.py    # makes the textures, blocks and sounds
npm run check                  # checks the scripts for mistakes
npm test                       # runs the tests
python tools/install.py        # installs both packs into Minecraft on this PC
python tools/package.py        # makes dist/The_Backrooms_<version>.mcaddon
```

## Credits and license

Based on the [Backrooms Wiki](https://backrooms-wiki.wikidot.com/). Everyone whose work this builds on is listed in [CREDITS.md](CREDITS.md).

Licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Not affiliated with or endorsed by Mojang, Microsoft or the Backrooms Wiki.
