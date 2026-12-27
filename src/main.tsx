import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { piano } from './audio';
import './styles.css';

registerSW({ immediate: true });
piano.prefetch();

render(<App />, document.getElementById('app')!);
