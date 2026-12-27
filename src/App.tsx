import { useEffect, useState } from 'preact/hooks';
import { Home } from './pages/Home';
import { Learn } from './pages/Learn';
import { Practice } from './pages/Practice';
import { TOPICS, type TopicId } from './topics';

function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onChange = () => {
      setHash(location.hash);
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

export function App() {
  const [, page, id] = useHash().replace(/^#/, '').split('/');
  const topic = TOPICS[id as TopicId];
  if (topic && page === 'learn') return <Learn topic={topic} />;
  if (topic && page === 'practice') return <Practice key={topic.id} topic={topic} />;
  return <Home />;
}
