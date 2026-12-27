import { piano } from '../audio';
import { TOPICS } from '../topics';

const isStandalone =
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);

export function Home() {
  return (
    <main class="page">
      <header class="home-header">
        <h1>Ear Trainer</h1>
        <p class="muted">Foundations: hear it, sing it, spell it.</p>
      </header>

      {Object.values(TOPICS).map((t, i) => (
        <a class="card topic-card" key={t.id} href={`#/practice/${t.id}`} onClick={() => void piano.unlock()}>
          <div class="topic-num">{i + 1}</div>
          <div class="topic-body">
            <h2>{t.title}</h2>
            <p class="muted">{t.tagline}</p>
          </div>
          <span class="topic-go">›</span>
        </a>
      ))}

      {isIOS && !isStandalone && (
        <p class="card hint">
          To use offline: tap <strong>Share</strong> → <strong>Add to Home Screen</strong>, then open it from there.
        </p>
      )}

      <footer class="muted small">
        Piano: Salamander Grand Piano by Alexander Holm (CC-BY 3.0). Notation: Bravura (SIL OFL 1.1).
      </footer>
    </main>
  );
}
