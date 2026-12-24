"""公開來源查詢：消防局 119 即時案件、NCDR 防災通報、NASA 衛星熱點。電腦版和雲端版共用。
不登入、不略過憑證檢查；網站規定不給自動讀取的（例如臺南市消防局）不抓。不用 AI。
雲端版只發布政府公開資料，不收媒體標題（媒體訂閱服務限個人非商業使用）。"""
import json, re, sys, time, csv, io, os, html, subprocess, email.utils, datetime as D
from concurrent.futures import ThreadPoolExecutor
TW = D.timezone(D.timedelta(hours=8))

def get(url, t=15):
    r = subprocess.run(['curl', '-sL', '--fail', '--proto', '=http,https', '--connect-timeout', '8', '-m', str(t), '-A', 'Mozilla/5.0', url], capture_output=True)
    if r.returncode: raise OSError(f'curl {r.returncode}')
    return r.stdout
def ms(s):
    try: return int(D.datetime.fromisoformat(s).timestamp() * 1000)
    except ValueError: return int(email.utils.parsedate_to_datetime(s).timestamp() * 1000)
def text(s): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', html.unescape(re.sub(r'<!\[CDATA\[|\]\]>', '', s or '')))).strip()

def cap():
    out = []
    for e in json.loads(get('https://alerts.ncdr.nat.gov.tw/JSONAtomFeed.ashx'))['entry']:
        s = e.get('summary'); s = s.get('#text', '') if isinstance(s, dict) else s or ''
        out.append(dict(id=e['id'], title=e['title'], at=ms(e['updated']), by=e['author']['name'], text=text(s)[:300], url='https://alerts.ncdr.nat.gov.tw/'))
    return out[:300]
def fire():
    B = 'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-21-viirs-c2/csv/J2_VIIRS_C2_SouthEast_Asia_'
    def rows(k): return [r for r in csv.DictReader(io.StringIO(get(B + k + '.csv', 40).decode())) if 21.8 < float(r['latitude']) < 25.4 and 119.9 < float(r['longitude']) < 122.1]
    day, week, out = rows('24h'), rows('7d'), []
    at = lambda r: int(D.datetime.strptime(r['acq_date'] + r['acq_time'].zfill(4), '%Y-%m-%d%H%M').replace(tzinfo=D.timezone.utc).timestamp() * 1000)
    old = [(float(r['longitude']), float(r['latitude'])) for r in week if at(r) < time.time() * 1000 - 30 * 36e5]
    for r in sorted(day, key=lambda r: -float(r['frp'])):
        x, y = float(r['longitude']), float(r['latitude'])
        if any(abs(o['x'] - x) < .015 and abs(o['y'] - y) < .015 for o in out): continue
        out.append(dict(id=f"{x:.2f}_{y:.2f}_{r['acq_date']}", x=x, y=y, frp=float(r['frp']), at=at(r), known=any(abs(a - x) < .015 and abs(b - y) < .015 for a, b in old)))
    return out

FD = [('高雄市', 'https://119dts.fdkc.gov.tw/DTS/caselist/html'), ('臺中市', 'https://www.fire.taichung.gov.tw/caselist/index.asp?Parser=99,8,226'),
      ('桃園市', 'https://www.tyfd.gov.tw/cht/index.php?act=caselist'), ('苗栗縣', 'https://119mlfire.mlfd.gov.tw/DTS/caselist/html'),
      ('南投縣', 'https://www.ntfd.gov.tw/index.php?act=caselist'), ('基隆市', 'https://klc-dt.klfd.klcg.gov.tw/DTS/caselist/html'), ('臺東縣', 'https://dt.ttfd.gov.tw/DTS/caselist/html')]
def rows119(b):
    """三種版型都變成 {欄名: 內容}"""
    b = re.sub(r'(?s)<!--.*?-->|<script.*?</script>', '', b); key = lambda s: re.sub(r'[\s：:]', '', text(s)); out = []
    R = [re.findall(r'(?s)<t[dh][^>]*>(.*?)</t[dh]>', r) for r in re.findall(r'(?s)<tr[^>]*>(.*?)</tr>', b)]
    H = next((i for i, r in enumerate(R) if any('案類' in key(c) for c in r)), None)
    if H is not None: return [dict(zip(map(key, R[H]), map(text, r))) for r in R[H + 1:] if len(r) == len(R[H])]
    for li in re.findall(r'(?s)<li>\s*(<span[^>]*data-th=.*?)(?=<li>|</ul>)', b):
        d = {key(k): text(re.split(r'<button', v)[0]) for k, v in re.findall(r'(?s)<span[^>]*data-th="([^"]+)"[^>]*>(.*?)</span>', li)}
        if d: out.append(d)
    for tr in re.findall(r'(?s)<div class="tr">(.*?)(?=<div class="tr">|<div class="text-end|$)', b):
        d = {key(k): text(v) for k, v in re.findall(r'(?s)<span class="title">([^<]+)</span>(.*?)</div>', tr)}
        s = re.search(r'(?s)<div class="td state">(.*?)</div>', tr)
        if d and s: d['執行狀況'] = text(s[1]); out.append(d)
    return out
def fd(city, url):
    out, b = [], get(url, 20).decode('utf-8', 'replace')
    if '案類' not in b: raise ValueError('格式變了')
    for r in rows119(b):
        kind, sub = r.get('案類', ''), r.get('案別', '')
        n = len({u for u in re.split(r'[,、，\s]+', r.get('派遣分隊', '')) if u})
        if kind == '緊急救護':  # 個人傷病不收，只留出動 3 隊以上的車禍
            if '車禍' not in sub or n < 3: continue
            kind = '車禍'
        elif kind not in ('火災',) and not re.search('搶救|救助|山域|水域', kind) and n < 3: continue
        when = r.get('受理時間') or r.get('發生時間') or r.get('受理案件時間') or ''
        m = re.match(r'(\d{4})[/-](\d\d)[/-](\d\d) (\d\d):(\d\d)', when)
        if not m: continue
        at = int(D.datetime(*map(int, m.groups()), tzinfo=TW).timestamp() * 1000)
        if time.time() * 1000 - at > 864e5: continue
        a = re.sub(r'\d+(?:之\d+)?[巷弄號鄰].*', '', r.get('發生地點', '')).strip().replace('台', '臺')  # 只到路名，不放門牌
        if a[:3] != city: a = city + a
        out.append(dict(id=f'{city}{at}{a}', city=city, at=at, kind=kind, sub='' if sub in ('其他', kind) else sub, addr=a, n=n, st=r.get('執行狀況', ''), url=url))
    return out
JOBS = [('NCDR 防災通報', 'cap', cap), ('NASA 熱點', 'fire', fire)] + [(c + '消防局', 'fd', lambda c=c, u=u: fd(c, u)) for c, u in FD]

def track(a, b, now):
    """同一件案子反覆追：出動隊數增加、狀態改變就記一筆"""
    if not a: return b
    b = {**b, 'n': max(a['n'], b['n'])}; t = []
    if b['n'] > a['n']: t.append(f"出動從 {a['n']} 隊增加到 {b['n']} 隊")
    if a['st'] and b['st'] and a['st'] != b['st']: t.append(f"狀態從「{a['st']}」變成「{b['st']}」")
    log = a.get('log', []) + ([dict(t=now, s='，'.join(t))] if t else [])
    return {**b, 'log': log[-8:]} if log else b
def cloud(prev, dst):
    """查一輪，和前一輪合併保留 24 小時，寫成一個檔"""
    try: old = json.load(open(prev, encoding='utf-8'))
    except (OSError, ValueError): old = {}
    now = int(time.time() * 1000); src, got = {}, {}
    def one(j):
        for k in (0, 1):
            try: return j, j[2]()
            except Exception as e:
                err = e
                if 'curl 28' in str(e) or 'curl 60' in str(e): break  # 不給連或憑證過期，再試也一樣
                time.sleep(3)
        print('沒查到', j[0], repr(err)[:120]); return j, None
    with ThreadPoolExecutor(9) as e:
        for (name, key, _), v in e.map(one, JOBS):
            src[name] = now if v is not None else old.get('src', {}).get(name, 0)
            if v is not None: got.setdefault(key, []).extend(v); print(name, len(v))
    if not got: sys.exit('全部來源都沒查到，保留上一輪')
    def keep(key, cap_):
        d = {i['id']: i for i in old.get(key, []) if now - i['at'] < 864e5}
        for i in got.get(key, []): d[i['id']] = track(d.get(i['id']), i, now) if key == 'fd' else i
        return sorted(d.values(), key=lambda i: -i['at'])[:cap_]
    out = dict(at=now, src=src, cap=keep('cap', 300), fd=keep('fd', 300), fire=got.get('fire', old.get('fire', [])), news=[])
    json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('通報', len(out['cap']), '消防案件', len(out['fd']), '熱點', len(out['fire']), os.path.getsize(dst), 'bytes')
if __name__ == '__main__': cloud(sys.argv[1], sys.argv[2])
