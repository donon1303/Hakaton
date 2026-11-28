#!/usr/bin/env python3
"""Локальный трекер команды. Python 3.9+, без сторонних библиотек."""
import csv
import hmac
import html
import io
import os
import secrets
import sqlite3
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit, urlencode

DB = Path(os.environ.get('TEAM_TRACKER_DB', str(Path(__file__).resolve().with_name('team_tracker.sqlite3'))))
PORT = int(os.environ.get('TEAM_TRACKER_PORT', '8765'))
TOKEN = secrets.token_urlsafe(32)
STATUSES = ('Новая', 'В работе', 'На проверке', 'Заблокирована', 'Готово')


def connect():
    conn = sqlite3.connect(DB, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA foreign_keys=ON')
    return conn


def init():
    with connect() as c:
        c.executescript('''
        CREATE TABLE IF NOT EXISTS members (
            id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE);
        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY, title TEXT NOT NULL, member_id INTEGER NOT NULL REFERENCES members(id),
            due TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
            created TEXT NOT NULL, updated TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS history (
            id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES tasks(id),
            happened TEXT NOT NULL, message TEXT NOT NULL);
        ''')


def esc(x):
    return html.escape(str(x if x is not None else ''), quote=True)


def now():
    return datetime.now().isoformat(sep=' ', timespec='seconds')


def options(items, selected=None):
    return ''.join(f'<option value="{esc(v)}"{" selected" if str(v)==str(selected) else ""}>{esc(label)}</option>' for v,label in items)


def hidden():
    return f'<input type="hidden" name="token" value="{TOKEN}">'


def field(label, name, value='', typ='text', required=False):
    return f'<label>{esc(label)} <input type="{typ}" name="{name}" value="{esc(value)}"{" required" if required else ""}></label> '


def select(label, name, items, selected=None):
    return f'<label>{esc(label)} <select name="{name}">{options(items,selected)}</select></label> '


def page(title, body):
    return f'''<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{esc(title)}</title><style>
    body{{font:15px system-ui,sans-serif;margin:24px;line-height:1.5}} table{{border-collapse:collapse;width:100%}} th,td{{border:1px solid #aaa;padding:7px;text-align:left;vertical-align:top}} form{{margin:8px 0}} input,select,button,textarea{{font:inherit;max-width:100%;margin:3px}} .overdue{{color:#a00;font-weight:bold}} .error{{color:#a00}} .scroll{{overflow-x:auto}} textarea{{width:95%;max-width:600px}} details{{min-width:220px}} h2{{margin-top:28px}} </style></head><body><h1>{esc(title)}</h1>{body}</body></html>'''


def get_dashboard(q):
    today = date.today().isoformat()
    with connect() as c:
        members = c.execute('SELECT * FROM members ORDER BY name').fetchall()
        tasks = c.execute('SELECT t.*, m.name FROM tasks t JOIN members m ON m.id=t.member_id ORDER BY CASE WHEN t.status=? THEN 1 ELSE 0 END, CASE WHEN t.due=\'\' THEN 1 ELSE 0 END, t.due, t.id DESC', ('Готово',)).fetchall()
        histories = c.execute('SELECT h.*,t.title FROM history h JOIN tasks t ON t.id=h.task_id ORDER BY h.id DESC LIMIT 50').fetchall()
    pairs = [(m['id'],m['name']) for m in members]
    def overdue(t): return bool(t['due'] and t['due']<today and t['status']!='Готово')
    def count(pred): return sum(1 for t in tasks if pred(t))
    active=count(lambda t:t['status']!='Готово')
    done=count(lambda t:t['status']=='Готово')
    blocked=count(lambda t:t['status']=='Заблокирована')
    msg = f'<p>{esc(q.get("message",[""])[0])}</p>' if q.get('message') else ''
    body = msg + f'<p><b>Всего:</b> {len(tasks)} · <b>Открыто:</b> {active} · <b>Готово:</b> {done} · <b>Просрочено:</b> {count(overdue)} · <b>Заблокировано:</b> {blocked}</p><p><a href="/export">Экспорт задач в CSV</a></p>'
    body += '<h2>Сотрудники</h2><form method="post" action="/member">'+hidden()+field('Имя','name',required=True)+'<button>Добавить сотрудника</button></form>'
    body += '<div class="scroll"><table><tr><th>Сотрудник</th><th>Открыто</th><th>В работе</th><th>На проверке</th><th>Готово</th><th>Просрочено</th><th>Заблокировано</th></tr>'
    for m in members:
        mt=[t for t in tasks if t['member_id']==m['id']]
        vals=[sum(t['status']!='Готово' for t in mt),sum(t['status']=='В работе' for t in mt),sum(t['status']=='На проверке' for t in mt),sum(t['status']=='Готово' for t in mt),sum(overdue(t) for t in mt),sum(t['status']=='Заблокирована' for t in mt)]
        body += '<tr><td>'+esc(m['name'])+'</td>'+''.join(f'<td>{v}</td>' for v in vals)+'</tr>'
    body += '</table></div><h2>Новая задача</h2>'
    if members:
        body += '<form method="post" action="/task">'+hidden()+field('Название','title',required=True)+select('Исполнитель','member_id',pairs)+field('Срок','due',typ='date')+'<br><label>Описание<br><textarea name="description" rows="2"></textarea></label><br><button>Создать задачу</button></form>'
    else: body += '<p>Сначала добавьте хотя бы одного сотрудника.</p>'
    mf=q.get('member',[''])[0]; sf=q.get('status',[''])[0]; search=q.get('search',[''])[0]; only=q.get('overdue',[''])[0]=='1'
    body += '<h2>Задачи</h2><form method="get">'+select('Исполнитель','member',[('','Все')]+pairs,mf)+select('Статус','status',[('','Все')]+[(s,s) for s in STATUSES],sf)+field('Поиск','search',search)+f'<label><input type="checkbox" name="overdue" value="1"{" checked" if only else ""}> Только просроченные</label> <button>Фильтр</button> <a href="/">Сбросить</a></form>'
    body += '<div class="scroll"><table><tr><th>ID / задача</th><th>Исполнитель</th><th>Срок</th><th>Статус</th><th>Обновлена</th><th>Действия</th></tr>'
    visible=0
    for t in tasks:
        if mf and str(t['member_id'])!=mf or sf and t['status']!=sf or only and not overdue(t) or search and search.casefold() not in (t['title']+' '+t['description']).casefold(): continue
        visible+=1
        due=esc(t['due'] or 'Без срока'); due=f'<span class="overdue">{due} (просрочено)</span>' if overdue(t) else due
        edit='<details><summary>Изменить / добавить отчёт</summary><form method="post" action="/update">'+hidden()+f'<input type="hidden" name="id" value="{t["id"]}">'+field('Название','title',t['title'],required=True)+'<br>'+select('Исполнитель','member_id',pairs,t['member_id'])+'<br>'+field('Срок','due',t['due'],'date')+'<br>'+select('Статус','status',[(s,s) for s in STATUSES],t['status'])+'<br><label>Описание<br><textarea name="description" rows="2">'+esc(t['description'])+'</textarea></label><br><label>Комментарий / результат / причина блокировки<br><textarea name="note" rows="2"></textarea></label><br><button>Сохранить</button></form></details>'
        body += f'<tr><td>#{t["id"]} <b>{esc(t["title"])}</b><br>{esc(t["description"])}</td><td>{esc(t["name"])}</td><td>{due}</td><td>{esc(t["status"])}</td><td>{esc(t["updated"])}</td><td>{edit}<a href="/history?id={t["id"]}">История задачи</a></td></tr>'
    if not visible: body += '<tr><td colspan="6">Нет задач по этому фильтру.</td></tr>'
    body += '</table></div><h2>Последние 50 событий</h2>'+history_table(histories)
    return page('Трекер команды',body)


def history_table(rows):
    return '<div class="scroll"><table><tr><th>Время</th><th>Задача</th><th>Событие</th></tr>'+''.join(f'<tr><td>{esc(h["happened"])}</td><td>#{h["task_id"]} {esc(h["title"])}</td><td>{esc(h["message"])}</td></tr>' for h in rows)+'</table></div>'


def validate_due(value):
    if value and date.fromisoformat(value).isoformat()!=value: raise ValueError('Некорректная дата')
    return value


def save(path,p):
    def val(k): return p.get(k,[''])[0].strip()
    def required(k,limit):
        v=val(k)
        if not v or len(v)>limit: raise ValueError('Заполните обязательные поля (не превышайте допустимую длину).')
        return v
    if not hmac.compare_digest(val('token'),TOKEN): raise PermissionError('Недействительная форма. Обновите страницу.')
    with connect() as c:
        if path=='/member':
            c.execute('INSERT INTO members(name) VALUES (?)',(required('name',100),)); return 'Сотрудник добавлен.'
        if path not in ('/task','/update'): raise ValueError('Неизвестное действие')
        title=required('title',250); member=int(val('member_id')); due=validate_due(val('due')); desc=val('description'); note=val('note'); stamp=now()
        if len(desc)>10000 or len(note)>10000: raise ValueError('Слишком длинный текст.')
        new_member=c.execute('SELECT name FROM members WHERE id=?',(member,)).fetchone()
        if not new_member: raise ValueError('Исполнитель не найден.')
        if path=='/task':
            cur=c.execute('INSERT INTO tasks(title,member_id,due,status,description,created,updated) VALUES(?,?,?,?,?,?,?)',(title,member,due,STATUSES[0],desc,stamp,stamp))
            c.execute('INSERT INTO history(task_id,happened,message) VALUES(?,?,?)',(cur.lastrowid,stamp,'Создана задача. Исполнитель: '+new_member['name']+('. Срок: '+due if due else '')+('. Описание: '+desc if desc else ''))); return 'Задача создана.'
        tid=int(val('id')); status=val('status')
        if status not in STATUSES: raise ValueError('Неизвестный статус.')
        # Acquire a write lock before reading to avoid lost history on concurrent updates.
        c.execute('BEGIN IMMEDIATE')
        old=c.execute('SELECT t.*,m.name FROM tasks t JOIN members m ON m.id=t.member_id WHERE t.id=?',(tid,)).fetchone()
        if not old: raise ValueError('Задача не найдена.')
        changes=[]
        for key,label,new in [('title','Название',title),('due','Срок',due),('status','Статус',status),('description','Описание',desc)]:
            if old[key]!=new: changes.append(f'{label}: {old[key] or "—"} → {new or "—"}')
        if old['member_id']!=member: changes.append(f'Исполнитель: {old["name"]} → {new_member["name"]}')
        if note: changes.append('Комментарий: '+note)
        if not changes: return 'Изменений нет.'
        c.execute('UPDATE tasks SET title=?,member_id=?,due=?,status=?,description=?,updated=? WHERE id=?',(title,member,due,status,desc,stamp,tid))
        c.execute('INSERT INTO history(task_id,happened,message) VALUES(?,?,?)',(tid,stamp,'; '.join(changes)))
        return 'Изменения сохранены.'


def safe_csv(v):
    s=str(v)
    return "'"+s if s.lstrip().startswith(('=','+','-','@')) or s.startswith(('\t','\r','\n')) else s


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # No console is attached when launched with pythonw.
        pass
    def reply(self, content, code=200, mime='text/html; charset=utf-8', filename=None):
        data=content.encode('utf-8') if isinstance(content,str) else content
        self.send_response(code); self.send_header('Content-Type',mime); self.send_header('Content-Length',str(len(data))); self.send_header('Cache-Control','no-store'); self.send_header('X-Content-Type-Options','nosniff'); self.send_header('X-Frame-Options','DENY'); self.send_header('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'")
        if filename: self.send_header('Content-Disposition',f'attachment; filename="{filename}"')
        self.end_headers(); self.wfile.write(data)
    def do_GET(self):
        u=urlsplit(self.path); q=parse_qs(u.query)
        if u.path=='/': return self.reply(get_dashboard(q))
        if u.path=='/history':
            with connect() as c:
                rows=c.execute('SELECT h.*,t.title FROM history h JOIN tasks t ON t.id=h.task_id WHERE t.id=? ORDER BY h.id DESC',(q.get('id',[''])[0],)).fetchall()
            return self.reply(page('История задачи','<a href="/">Назад</a>'+history_table(rows)))
        if u.path=='/export':
            f=io.StringIO(); w=csv.writer(f,delimiter=';'); w.writerow(['ID','Задача','Исполнитель','Срок','Статус','Описание','Создана','Обновлена'])
            with connect() as c:
                for r in c.execute('SELECT t.id,t.title,m.name,t.due,t.status,t.description,t.created,t.updated FROM tasks t JOIN members m ON m.id=t.member_id ORDER BY t.id'): w.writerow([safe_csv(v) for v in r])
            return self.reply(f.getvalue().encode('utf-8-sig'),mime='text/csv; charset=utf-8',filename='team_tasks.csv')
        return self.reply(page('Страница не найдена','<a href="/">Назад</a>'),404)
    def do_POST(self):
        try:
            length=int(self.headers.get('Content-Length','0'))
            if length<1 or length>1000000: raise ValueError('Недопустимый размер формы.')
            if self.headers.get_content_type()!='application/x-www-form-urlencoded': raise ValueError('Неверный формат формы.')
            p=parse_qs(self.rfile.read(length).decode('utf-8'),keep_blank_values=True,max_num_fields=30)
            message=save(urlsplit(self.path).path,p)
        except PermissionError as e: return self.reply(page('Ошибка',esc(e)+' <a href="/">Назад</a>'),403)
        except (ValueError, sqlite3.IntegrityError) as e:
            message='Такой сотрудник уже есть или данные некорректны.' if isinstance(e,sqlite3.IntegrityError) else str(e)
            return self.reply(page('Ошибка',f'<p class="error">{esc(message)}</p><a href="/">Назад</a>'),400)
        self.send_response(303); self.send_header('Location','/?'+urlencode({'message':message})); self.end_headers()


def launch_desktop():
    import tkinter as tk
    from tkinter import messagebox
    import threading
    import webbrowser

    root = tk.Tk()
    root.title('Team Tracker')
    root.resizable(False, False)
    root.withdraw()
    server = None
    try:
        init()
        try:
            server = ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
        except OSError:
            server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    except Exception as exc:
        messagebox.showerror('Team Tracker', f'Не удалось запустить программу:\n{exc}', parent=root)
        root.destroy()
        return

    url = f'http://127.0.0.1:{server.server_port}/'
    worker = threading.Thread(target=server.serve_forever, daemon=True)
    worker.start()

    def open_browser():
        try:
            if not webbrowser.open(url):
                messagebox.showinfo('Team Tracker', f'Откройте в браузере:\n{url}', parent=root)
        except Exception:
            messagebox.showinfo('Team Tracker', f'Откройте в браузере:\n{url}', parent=root)

    def stop():
        root.protocol('WM_DELETE_WINDOW', lambda: None)
        server.shutdown()
        server.server_close()
        root.destroy()

    panel = tk.Frame(root, padx=20, pady=16)
    panel.pack()
    tk.Label(panel, text='Team Tracker запущен', font=('TkDefaultFont', 12, 'bold')).pack(pady=(0, 8))
    tk.Label(panel, text='Рабочая страница открывается в браузере.').pack()
    address = tk.Entry(panel, width=44, justify='center')
    address.insert(0, url)
    address.configure(state='readonly')
    address.pack(pady=8)
    tk.Button(panel, text='Открыть программу', command=open_browser, width=28).pack(pady=4)
    tk.Button(panel, text='Завершить работу', command=stop, width=28).pack(pady=4)
    tk.Label(panel, text='Данные сохраняются автоматически.\nЗакрытие этого окна останавливает программу.', justify='center').pack(pady=(8, 0))
    root.protocol('WM_DELETE_WINDOW', stop)
    root.deiconify()
    root.after(150, open_browser)
    try:
        root.mainloop()
    finally:
        if worker.is_alive():
            server.shutdown()
            server.server_close()


if __name__ == '__main__':
    launch_desktop()
