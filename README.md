# Castaway Reef

Your plane is in pieces and the sea is all around you. Build a camp, learn the reef and spear your supper.

A third-person survival game that runs in the browser, made with three.js and hand-written shaders.

**Play:** https://bedinski.github.io/Maui/

Play on a phone or tablet with your thumbs, or on a computer with a mouse and keyboard or a gamepad.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Move |
| Mouse | Look |
| Shift | Run, kick harder |
| Space | Jump, swim up |
| C | Swim down |
| Right mouse | Aim |
| Left mouse | Hold to draw the spear, let go to throw, hold to reel in |
| E | Use, hold to work |
| Tab | Pack and crafting |
| Q | Eat or drink |
| Esc | Pause and settings |

### On a phone or tablet

| Thumb | Action |
| --- | --- |
| Left | Move. Push further to run or kick hard |
| Right | Drag anywhere to look |
| Gold hand | Use. One tap finishes the job |
| Arrow | Jump, dive, come up for air |
| Spear | Hold, drag to aim, let go to throw. Hold to reel in |

It works both ways up, and best sideways. For full screen on an iPhone: Share, then Add to Home Screen. Graphics adjust themselves to the phone; you can also set them in the pause menu.

To save battery, phones draw 30 pictures a second. For 60, choose Smoothest next to Motion in the pause menu.

## What there is to do

- Cook dishes at the campfire. Each one gives a perk for a while, such as longer breath or faster swimming.
- Spend pearls on lasting upgrades: lungs, weight belt, dive lamp, barbed tip and double bands.
- Build a radio and follow Ada's story to the smugglers' boat and the false light.
- Fill the reef book. Finished pages unlock a recipe, camp pieces and pearls.
- Watch the sky and sea: storms, shining water, bait balls and a passing whale. Storms wash things ashore.

## Run it yourself

```
npm install
npm run dev
```

`npm run build` writes the finished site to `dist`. Add `?touch` to the address to try the phone version on a computer. `tools/prep_models.sh lite` remakes the smaller phone models.

## Credits

The survivor character is from the Microsoft Rocketbox avatar library (MIT licence). Font: Outfit (SIL Open Font Licence).
