const symbols = {
  down: '<path d="m5 9 7 7 7-7"/>',
  search: '<circle cx="10.7" cy="10.6" r="7.4"/><path d="m16.3 16.4 5 5"/>',
  bell: '<path d="M4 17.6c1.4-1.5 2-2.7 2-7a6 6 0 0 1 12 0c0 4.3.6 5.5 2 7l.2.8H3.8zM9.8 21a2.7 2.7 0 0 0 4.4 0M11 3.8a1 1 0 0 1 2 0"/>',
  home: '<path d="M2.3 10.8 12 2.7l9.7 8.1M4.5 9.7v10.2a1 1 0 0 0 1 1h4.4v-7h4.2v7h4.4a1 1 0 0 0 1-1V9.7"/>',
  'square-check': '<rect x="2.7" y="2.7" width="18.6" height="18.6" rx="3.2"/><path d="m7 12.2 3.2 3.2 6.6-6.7"/>',
  layers: '<path d="m2 7.2 10-5 10 5-10 5zM2 12l10 5 10-5M2 16.8l10 5 10-5"/>',
  people: '<circle cx="9.2" cy="7.2" r="3.5"/><path d="M1.8 20v-1.4c0-3.5 3.1-5.3 7.4-5.3s7.4 1.8 7.4 5.3V20M16.3 4.7a3.2 3.2 0 0 1 0 6.2M18.6 13.7c2.3.9 3.4 2.4 3.4 4.7v1.1"/>',
  bars: '<path d="M3 20v-4M7.5 20v-8.2M12 20V8M16.5 20V3M21 20V9.5"/>',
  sparks: '<path d="M12.8 4.8c.8 4.6 3 6.8 7.2 7.8-4.2.9-6.4 3.3-7.2 7.9-.9-4.6-3.1-7-7.4-7.9 4.3-1 6.5-3.2 7.4-7.8Z"/><path d="M4.3 1.8c.3 2.1 1.2 3 3.1 3.5-1.9.4-2.8 1.4-3.1 3.5-.4-2.1-1.3-3.1-3.2-3.5 1.9-.5 2.8-1.4 3.2-3.5Z" fill="currentColor" stroke="none"/><path d="M21.3 2.4v3m-1.5-1.5h3" stroke-width="1.2"/>',
  code: '<path d="m7.2 6.4-5 5.6 5 5.6M16.8 6.4l5 5.6-5 5.6M14.5 3.5l-5 17"/>',
  check: '<path d="m3.5 12.2 5.7 5.6L20.8 6.2"/>',
  arrow: '<path d="M3.2 12h16.9M14 5.8l6.4 6.2-6.4 6.2"/>',
  external: '<path d="M5 19 18 6M8.5 6H18v9.5"/>'
};
function icon(name) {
  return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + symbols[name] + '</svg>';
}
document.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });

const graph = document.querySelector('.memory');
const nodes = Object.fromEntries([...graph.querySelectorAll('[data-node]')].map(el => [el.dataset.node, el]));
const wires = Object.fromEntries(['change', 'decision', 'result'].map(id => [id, document.getElementById('wire-' + id)]));
function route() {
  const frame = graph.getBoundingClientRect();
  function bounds(el) {
    const r = el.getBoundingClientRect();
    return { left: r.left - frame.left, right: r.right - frame.left, y: r.top + r.height / 2 - frame.top, width: r.width };
  }
  const mind = bounds(nodes.mind);
  const start = mind.left + mind.width * .023;
  const end = mind.right - mind.width * .023;
  for (const id of ['change','decision']) {
    const node = bounds(nodes[id]);
    const bend = (start - node.right) * .55;
    wires[id].setAttribute('d', `M ${node.right} ${node.y} C ${node.right + bend} ${node.y}, ${start - bend} ${mind.y}, ${start} ${mind.y}`);
  }
  const result = bounds(nodes.result);
  wires.result.setAttribute('d', `M ${end} ${mind.y} H ${result.left - 4}`);
  const arrowSize = Math.max(4, mind.width * .056);
  document.getElementById('arrow-tip').setAttribute('d', `M ${result.left} ${mind.y} l ${-arrowSize * 1.7} ${-arrowSize} l ${arrowSize * .43} ${arrowSize} l ${-arrowSize * .43} ${arrowSize} Z`);
  for (const [id, x] of [['in',start],['out',end]]) {
    const port = document.getElementById('port-' + id);
    port.setAttribute('cx', x);
    port.setAttribute('cy', mind.y);
  }
}
new ResizeObserver(route).observe(graph);
document.fonts.ready.then(route);
route();

let hover = '', focus = '', pulse = '';
let pulseTimer;
function illuminate() {
  const key = pulse || hover || focus;
  const both = key === 'mind' || key === 'result';
  for (const id of Object.keys(nodes)) {
    nodes[id].toggleAttribute('data-lit', !!key && (both || [key, 'mind', 'result'].includes(id)));
  }
  for (const id of Object.keys(wires)) {
    wires[id].toggleAttribute('data-lit', !!key && (both || [key, 'result'].includes(id)));
  }
}
function pulseRoute(id) {
  clearTimeout(pulseTimer);
  pulse = id;
  illuminate();
  pulseTimer = setTimeout(() => { pulse = ''; illuminate(); }, 1100);
}
for (const [id, node] of Object.entries(nodes)) {
  node.addEventListener('pointerenter', () => { hover = id; illuminate(); });
  node.addEventListener('pointerleave', () => { hover = ''; illuminate(); });
  node.addEventListener('focus', () => { focus = node.matches(':focus-visible') ? id : ''; illuminate(); });
  node.addEventListener('blur', () => { focus = ''; illuminate(); });
  node.addEventListener('click', () => pulseRoute(id));
}

const input = document.getElementById('question');
const status = document.getElementById('status');
document.getElementById('open-task').addEventListener('click', () => {
  pulseRoute('result');
  status.textContent = 'Задача FE-12. Подключить API проектов.';
});
document.getElementById('source').addEventListener('click', () => pulseRoute('decision'));
document.getElementById('prepare').addEventListener('click', () => {
  if (!input.value.trim()) input.value = 'Подготовь задание агенту по FE-12: подключить API проектов.';
  input.focus();
});
document.querySelector('.arc-item.assistant').addEventListener('click', () => input.focus());
document.querySelector('.arc-item.tasks').addEventListener('click', () => pulseRoute('result'));
document.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (button) {
    button.classList.add('flash');
    setTimeout(() => button.classList.remove('flash'), 480);
  }
});
let feedbackTimer;
const send = document.querySelector('.ask button');
document.querySelector('.ask').addEventListener('submit', event => {
  event.preventDefault();
  if (!input.value.trim()) { input.focus(); return; }
  clearTimeout(feedbackTimer);
  send.innerHTML = icon('check');
  status.textContent = 'Демонстрация отправки. Текст остаётся в поле.';
  pulseRoute('mind');
  feedbackTimer = setTimeout(() => { send.innerHTML = icon('arrow'); status.textContent = ''; }, 1300);
});
