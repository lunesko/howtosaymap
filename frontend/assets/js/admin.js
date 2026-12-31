const $ = id => document.getElementById(id);
const main = document.querySelector('main');
let token = '', page = 0, version = 0;
let player;

function stop() {
  if (!player) return;
  player.pause();
  URL.revokeObjectURL(player.src);
  player.remove();
  player = null;
}
function logout() {
  version++;
  token = '';
  stop();
  $('rows').replaceChildren();
  main.hidden = true;
  $('login').hidden = false;
  $('message').textContent = '';
}
async function request(path, method = 'GET', data) {
  const headers = {'X-Admin-Token':token};
  if (data) headers['Content-Type'] = 'application/json';
  const response = await fetch('/api/admin/recordings' + path, {
    headers, method, body: JSON.stringify(data), cache:'no-store'
  });
  if (response.status === 401) logout();
  if (!response.ok) throw new Error('Помилка ' + response.status + '. Перевірте доступ і дані.');
  return response;
}
async function run(action) {
  $('message').textContent = '';
  try { await action(); } catch (err) { $('message').textContent = err.message; }
}
function button(title, action) {
  const el = document.createElement('button');
  el.textContent = title;
  el.type = 'button';
  el.onclick = () => run(async () => {
    el.disabled = true;
    try { await action(); } finally { el.disabled = false; }
  });
  return el;
}
function card(row) {
  const article = document.createElement('article');
  const title = document.createElement('h3');
  title.textContent = [row.phraseKey, row.phraseText, row.city, row.speakerName, row.language].filter(Boolean).join(' · ');
  const path = '/' + encodeURIComponent(row.id);
  const actions = document.createElement('div');
  actions.className = 'actions';
  if ($('filter').value === 'archive') {
    const link = document.createElement('a');
    link.href = '/?' + new URLSearchParams({phrase:row.phraseKey, voice:row.id});
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Відкрити запис';
    actions.append(link,button('Закрити скаргу',async () => {
      await request('/archive'+path+'/report','DELETE');
      await refresh();
    }));
    article.append(title,actions);
    return article;
  }
  actions.append(button('Прослухати', async () => {
    const blob = await (await request(path + '/audio')).blob();
    if (!article.isConnected) return;
    stop();
    player = new Audio(URL.createObjectURL(blob));
    player.controls = true;
    article.insertBefore(player, actions);
    await player.play();
  }));
  for (const [status,label] of Object.entries({approved:'Схвалити',rejected:'Відхилити',pending:'На перевірку'})) {
    const control = button(label,async () => {
      await request(path,'PATCH',{status});
      await refresh();
    });
    control.dataset.action = status;
    actions.append(control);
  }
  actions.append(button('Видалити',async () => {
    if (!confirm('Видалити запис і файл назавжди?')) return;
    await request(path,'DELETE');
    await refresh();
  }));
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'Редагувати запис';
  const form = document.createElement('form');
  const fields = {phraseText:'Текст',city:'Місто',country:'Країна',language:'Мова',dialect:'Діалект',lat:'Широта',lng:'Довгота'};
  for (const [key,name] of Object.entries(fields)) {
    const label = document.createElement('label');
    label.textContent = name;
    const input = document.createElement('input');
    input.value = row[key] ?? '';
    input.name = key;
    input.required = key !== 'dialect';
    if (key === 'lat' || key === 'lng') {
      input.type = 'number';
      input.step = 'any';
    }
    label.append(input);
    form.append(label);
  }
  const scope = document.createElement('select');
  scope.name = 'scope';
  scope.setAttribute('aria-label','Тип місця');
  for (const [key,name] of Object.entries({city:'Місто',region:'Регіон',country:'Країна',area:'Мовний ареал'})) {
    scope.add(new Option(name,key));
  }
  scope.value = row.scope || 'city';
  form.append(scope);
  const save = document.createElement('button');
  save.textContent = 'Зберегти';
  form.append(save);
  form.onsubmit = event => {
    event.preventDefault();
    run(async () => {
      await request(path+'/metadata','PUT',Object.fromEntries(new FormData(form)));
      await refresh();
    });
  };
  details.append(summary,form);
  article.append(title,actions,details);
  return article;
}
async function refresh() {
  const seq = ++version;
  const filter = $('filter').value;
  const {counts,rows} = await (await request('?filter='+filter+'&page='+page)).json();
  if (seq !== version) return;
  if (!rows.length && page) {page--; return refresh();}
  stop();
  $('login').hidden = true;
  main.hidden = false;
  $('stats').textContent = [...$('filter').options].map(o=>o.text+' · '+counts[o.value]).join(' | ');
  $('rows').replaceChildren(...rows.map(card));
  if (!rows.length) $('rows').textContent = 'Черга порожня';
  $('page').textContent = String(page+1);
  $('prev').disabled = page === 0;
  $('next').disabled = (page+1)*20 >= counts[filter];
}
async function dictionary() {
  const terms = await (await fetch('/api/phrases')).json();
  $('terms').replaceChildren(new Option('Нова фраза',''),...terms.map(t=>new Option(t.labelUk,t.id)));
  $('terms').onchange = () => {
    const term = terms.find(t=>t.id === $('terms').value);
    const inputs = $('dictionary').elements;
    inputs.namedItem('id').value = term?.id ?? '';
    inputs.uk.value = term?.labelUk ?? '';
    inputs.en.value = term?.labelEn ?? '';
  };
  $('terms').onchange();
}
$('login').onsubmit = e => {
  e.preventDefault();
  token = e.target.elements.token.value.trim();
  e.target.reset();
  page = 0;
  run(async()=>{await refresh(); if(token) await dictionary();});
};
$('dictionary').onsubmit = e => {
  e.preventDefault();
  run(async()=>{
    await request('/dictionary','PUT',Object.fromEntries(new FormData(e.target)));
    await dictionary();
    $('message').textContent='Фразу збережено';
  });
};
$('filter').onchange = () => {page=0; run(refresh);};
$('reload').onclick = () => run(refresh);
$('prev').onclick = () => {page--; run(refresh);};
$('next').onclick = () => {page++; run(refresh);};
$('logout').onclick = logout;
window.addEventListener('pagehide',logout);
