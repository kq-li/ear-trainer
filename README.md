# Ear Trainer

An offline-capable PWA for ear training and jazz theory foundations: intervals, triads, and seventh chords.

Each topic has four practice modes:

- **Identify**: hear it, name it. After answering, tap any option to hear it and compare.
- **Transcribe**: hear it, then write the notes on the keyboard or on a grand staff (first note given). Sound while
  writing can be turned off to make it a pure ear exercise.
- **Sing**: hear a starting note, sing the target, then check and grade yourself.
- **Spell**: theory drill. Build an interval or chord from its name, on the keyboard or the staff. On the staff,
  spelling counts (a minor 6th above E is C, not B♯).

Chord topics can include inversions (Identify can ask about the quality, the inversion, or both) and open voicings
(the note above the bass lifted an octave: C G E, C G B E). Correct answers move on after a second.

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

- Piano samples: [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3) by Alexander Holm, CC-BY 3.0.
- Music notation: a subset of [Bravura](https://github.com/steinbergmedia/bravura) by Steinberg Media Technologies,
  SIL Open Font License 1.1 (`licenses/Bravura-OFL.txt`).
