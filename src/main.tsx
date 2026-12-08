import { render } from 'solid-js/web';
import { startPwa } from '@/pwa/client';
import { App } from '@/app';
import './app/styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root element not found');

startPwa();
render(() => <App />, root);
