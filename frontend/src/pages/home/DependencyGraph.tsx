import { useLayoutEffect, useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import type { ProjectEvent, Task } from '../../data/model';
import { AISphere } from '../../components/AISphere';
import { Icon, type IconName } from '../../components/Icon';

export type NodeKey = 'change' | 'decision' | 'mind' | 'result';

function measure(graph: HTMLDivElement) {
  const frame = graph.getBoundingClientRect();
  function bounds(key: NodeKey) {
    const node = graph.querySelector<HTMLElement>(`[data-node="${key}"]`)!;
    const r = node.getBoundingClientRect();
    return { left: r.left - frame.left, right: r.right - frame.left, y: r.top + r.height / 2 - frame.top, width: r.width };
  }
  const mind = bounds('mind');
  const start = mind.left + mind.width * .023, end = mind.right - mind.width * .023;
  function incoming(key: 'change' | 'decision') {
    const node = bounds(key);
    const bend = (start - node.right) * .55;
    return `M ${node.right} ${node.y} C ${node.right + bend} ${node.y}, ${start - bend} ${mind.y}, ${start} ${mind.y}`;
  }
  const result = bounds('result');
  const size = Math.max(4, mind.width * .056);
  return {
    change: incoming('change'), decision: incoming('decision'),
    result: `M ${end} ${mind.y} H ${result.left - 4}`,
    arrow: `M ${result.left} ${mind.y} l ${-size * 1.7} ${-size} l ${size * .43} ${size} l ${-size * .43} ${size} Z`,
    start, end, y: mind.y
  };
}

interface Props {
  change: ProjectEvent; decision: ProjectEvent; task: Pick<Task, 'id'> & { statusLabel: string };
  description?: string;
  pulse: NodeKey | null; onPulse: (key: NodeKey) => void;
}
export function DependencyGraph({ change, decision, task, pulse, onPulse, description }: Props) {
  const graph = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<ReturnType<typeof measure>>();
  const [hover, setHover] = useState<NodeKey | null>(null);
  const [focus, setFocus] = useState<NodeKey | null>(null);
  useLayoutEffect(() => {
    const el = graph.current!;
    let mounted = true;
    const update = () => { if (mounted) setLines(measure(el)); };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.querySelectorAll('[data-node]').forEach(node => observer.observe(node));
    void document.fonts.ready.then(update);
    return () => { mounted = false; observer.disconnect(); };
  }, []);
  const active = pulse ?? hover ?? focus;
  function lit(key: NodeKey) {
    return active && (active === key || active === 'mind' || active === 'result' || key === 'mind' || key === 'result') ? '' : undefined;
  }
  function interactions(key: NodeKey) {
    return {
      'data-node': key, 'data-lit': lit(key),
      onPointerEnter: () => setHover(key), onPointerLeave: () => setHover(null),
      onFocus: (e: React.FocusEvent<HTMLButtonElement>) => setFocus(e.currentTarget.matches(':focus-visible') ? key : null),
      onBlur: () => setFocus(null), onClick: () => onPulse(key)
    };
  }
  return <div ref={graph} className="memory" role="group" aria-label={description ?? `Коллективная память. Изменение и решение команды через ИИ-тимлида разблокировали задачу ${task.id}.`}>
    <svg className="links" aria-hidden="true">{lines && <>
      {(['change', 'decision', 'result'] as const).map(key =>
        <path key={key} id={'wire-' + key} className="wire" data-lit={lit(key)} d={lines[key]} />)}
      <path className="tip" d={lines.arrow} />
      <circle r="2.5" cx={lines.start} cy={lines.y} /><circle r="2.2" cx={lines.end} cy={lines.y} />
    </>}</svg>
    <GraphNode className="node node-change" icon="code" label={change.label} detail={change.summary} {...interactions('change')} />
    <GraphNode className="node node-decision" icon="check" label={decision.label} detail={decision.summary} {...interactions('decision')} />
    <button type="button" className="mind" aria-label="ИИ-тимлид связывает события с задачей" {...interactions('mind')}><AISphere /></button>
    <GraphNode className="node node-result" icon="layers" label={'Задача ' + task.id} detail={task.statusLabel} {...interactions('result')} />
  </div>;
}
function GraphNode({ icon, label, detail, ...props }: ComponentProps<'button'> & { icon: IconName; label: string; detail: string }) {
  return <button type="button" {...props}>
    <span className="node-sign"><Icon name={icon} /></span>
    <span className="node-copy"><strong>{label}</strong><small>{detail}</small></span>
  </button>;
}
