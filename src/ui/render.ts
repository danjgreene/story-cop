// Draws whichever screen is current, keeping the Editor's conversation scrolled to the bottom.
import { cur } from '../story/db';
import { UI } from './state';
import { home } from './home';
import { kick } from './kick';
import { cop } from './cop';

export function renderApp() {
  const app = document.getElementById('app'); const keep = document.querySelector('.elog') ? document.querySelector('.elog').scrollTop : null;
  app.replaceChildren(UI.view === 'cop' && cur() ? cop() : UI.view === 'kick' && UI.kick ? kick() : home());
  const left = document.querySelector('.elog'); if (left) left.scrollTop = UI.stick === false && keep != null ? keep : left.scrollHeight;
}
