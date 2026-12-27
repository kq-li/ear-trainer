# Ear Trainer

An offline-capable PWA for ear training and jazz theory foundations: intervals, triads, and seventh chords.

Each topic has a **Learn** page (explanations, playable examples in any key, song references for intervals) and a
**Practice** page with four modes:

- **Identify**: hear it, name it. After answering, tap any option to hear it and compare.
- **Transcribe**: hear it, find the notes on the keyboard (root given).
- **Sing**: hear a starting note, sing the target, then check and grade yourself.
- **Spell**: theory drill. Build an interval or chord on the keyboard from its name.

## Develop

```sh
npm install
npm run dev      # http://localhost:5173
npm test         # theory unit tests
npm run build    # production build in dist/
```

## Put it on an iPhone

Service workers need HTTPS, so host the `dist/` build somewhere with HTTPS. The included GitHub Actions workflow
deploys to GitHub Pages on every push to `master` (enable Pages → Source: GitHub Actions in the repo settings).

Then in Safari: open the site → Share → **Add to Home Screen**. Open it from the home screen once while online. After
that it works fully offline. Sound plays even with the silent switch on (iOS 17+).

## Credits

Piano samples: [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3) by Alexander Holm, CC-BY 3.0.
