import { render } from 'preact';
import css from './ui/app/Probe.module.css';
import './ui/theme/tokens.css';
import './ui/theme/base.css';

render(<h1 class={css['probe']}>AIdle</h1>, document.getElementById('app')!);
