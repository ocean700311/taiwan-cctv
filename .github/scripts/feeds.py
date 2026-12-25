"""公開來源查詢：消防局 119 即時案件、國道即時事件、警廣路況、NCDR 防災通報、NASA 衛星熱點、Google 搜尋趨勢。電腦版和雲端版共用。
不登入、不略過憑證檢查；網站規定不給自動讀取的（例如臺南市消防局）不抓。不用 AI。
雲端版只發布政府公開資料，不收媒體標題（媒體訂閱服務限個人非商業使用）。"""
import json, re, sys, time, csv, io, os, html, math, random, subprocess, unicodedata, collections, email.utils, datetime as D, threading
from concurrent.futures import ThreadPoolExecutor
TW = D.timezone(D.timedelta(hours=8))

GAP, LAST = threading.Lock(), [0]
def get(url, t=15, post=None):
    if 'alerts.ncdr.nat.gov.tw' not in url: return pull(url, t, post)
    with GAP:  # 示警平台會擋太密的查詢：一次只查一個，中間隔 4 秒
        time.sleep(max(0, LAST[0] + 4 - time.time()))
        try: return pull(url, t, post)
        finally: LAST[0] = time.time()
def pull(url, t=15, post=None):
    r = subprocess.run(['curl', '-sL', '--fail', '--proto', '=http,https', '--connect-timeout', '8', '-m', str(t), '-A', 'Mozilla/5.0', *(['--data', post] if post else []), url], capture_output=True)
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
CAPS = {}
def quake():
    """中央氣象署地震報告（示警平台的地震專用清單，很小、可以勤查），震央、規模、震度從通報檔讀"""
    b = get('https://alerts.ncdr.nat.gov.tw/RssAtomFeed.ashx?AlertType=6').decode('utf-8', 'replace'); out = []
    if '<feed' not in b: raise ValueError('格式變了')
    for e in re.findall(r'(?s)<entry>(.*?)</entry>', b)[:6]:
        i = text(re.search(r'<id>(.*?)</id>', e)[1]); u = re.search(r'href="(https://alerts\.ncdr\.nat\.gov\.tw/[^"]+\.cap)"', e)
        if i not in CAPS and u:
            try: c = get(u[1]).decode('utf-8', 'replace')
            except OSError:
                if not out and not CAPS: raise
                continue  # 這一筆下一輪再補
            v = dict(re.findall(r'<valueName>([^<]*)</valueName>\s*<value>([^<]*)</value>', c)); y, x = map(float, v['EventLatLon'].split()[0].split(','))
            top = re.search(r'最大震度(\S+?)(\d)([級弱強])', c)
            CAPS[i] = dict(id=i, at=ms(v['EventOriginTime']), pub=ms(re.search(r'<sent>(.*?)</sent>', c)[1]), x=x, y=y, m=float(re.search(r'[\d.]+', v['EventMagnitudeDescription'])[0]), deep=v.get('EventDepth', ''), where=v.get('EventLocationName', ''), top=top[1] if top else '', lv=int(top[2]) if top else 0, lvt=(top[2] + (' 級' if top[3] == '級' else top[3])) if top else '')
        if i in CAPS: out.append(CAPS[i])
    return out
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
      ('南投縣', 'https://www.ntfd.gov.tw/index.php?act=caselist'), ('彰化縣', 'https://www.chfd.gov.tw/RealInfo/index.aspx?Parser=99,3,29'), ('嘉義市', 'https://cyfd.chiayi.gov.tw/Common/Getfdcaselist.ashx?mode=Page'), ('嘉義縣', 'https://cycfb.cyhg.gov.tw/DisasterPrevent.aspx?n=5F10482409025004&sms=ED4E0CDDC2EA92E6'),
      ('基隆市', 'https://klc-dt.klfd.klcg.gov.tw/DTS/caselist/html'), ('臺東縣', 'https://dt.ttfd.gov.tw/DTS/caselist/html')]
def rows119(b):
    """三種版型都變成 {欄名: 內容}"""
    b = re.sub(r'(?s)<!--.*?-->|<script.*?</script>|<span class="sr-only">.*?</span>', '', b); key = lambda s: re.sub(r'[\s：:]', '', text(s)); out = []
    R = [re.findall(r'(?s)<t[dh][^>]*>(.*?)</t[dh]>', r) for r in re.findall(r'(?s)<tr[^>]*>(.*?)</tr>', b)]
    H = next((i for i, r in enumerate(R) if any('案類' in key(c) for c in r)), None)
    if H is not None: return [dict(zip(map(key, R[H]), map(text, r))) for r in R[H + 1:] if len(r) == len(R[H])]
    for li in re.findall(r'(?s)<li[^>]*>\s*(<span[^>]*data-th=.*?)(?=<li[ >]|</ul>)', b):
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
        if not kind and '案類-細項' in r: kind, _, sub = r['案類-細項'].partition('-')
        n = len({u for u in re.split(r'[,、，\s]+', r.get('派遣分隊', '')) if u})
        if kind == '緊急救護':  # 個人傷病不收，只留出動 3 隊以上的車禍
            if '車禍' not in sub or n < 3: continue
            kind = '車禍'
        elif kind not in ('火災',) and not re.search('搶救|救助|山域|水域', kind) and n < 3: continue
        when = r.get('受理時間') or r.get('發生時間') or r.get('受理案件時間') or ''
        when = re.sub(r'^(1\d\d)(?=-)', lambda m: str(int(m[1]) + 1911), when)  # 民國年
        m = re.match(r'(\d{4})[/-](\d\d)[/-](\d\d) (\d\d):(\d\d)', when)
        if not m: continue
        at = int(D.datetime(*map(int, m.groups()), tzinfo=TW).timestamp() * 1000)
        if time.time() * 1000 - at > 864e5: continue
        a = re.sub(r'\d+(?:之\d+)?[巷弄號鄰].*', '', r.get('發生地點') or r.get('案發地點', '')).strip().replace('台', '臺')  # 只到路名，不放門牌
        if a[:3] != city: a = city + a
        out.append(dict(id=f'{city}{at}{a}', city=city, at=at, kind=kind, sub='' if sub in ('其他', kind) else sub, addr=a, n=n, st=r.get('執行狀況') or r.get('案件狀態', ''), url=url))
    return out
def wgs(x, y):
    """臺灣二度分帶座標（TWD97）換成經緯度"""
    a, f, k = 6378137.0, 1 / 298.257222101, .9999; e = f * (2 - f); q = e / (1 - e); r = (1 - math.sqrt(1 - e)) / (1 + math.sqrt(1 - e))
    m = y / k / (a * (1 - e / 4 - 3 * e * e / 64 - 5 * e ** 3 / 256))
    p = m + (3 * r / 2 - 27 * r ** 3 / 32) * math.sin(2 * m) + (21 * r * r / 16 - 55 * r ** 4 / 32) * math.sin(4 * m) + 151 * r ** 3 / 96 * math.sin(6 * m)
    s, c, t = math.sin(p), math.cos(p), math.tan(p); N = a / math.sqrt(1 - e * s * s); M = a * (1 - e) / (1 - e * s * s) ** 1.5; C = q * c * c; T = t * t; d = (x - 250000) / N / k
    la = p - N * t / M * (d * d / 2 - (5 + 3 * T + 10 * C - 4 * C * C - 9 * q) * d ** 4 / 24)
    lo = (d - (1 + 2 * T + C) * d ** 3 / 6) / c
    return round(121 + math.degrees(lo), 5), round(math.degrees(la), 5)
def taipei():
    """臺北市公開案件頁：地點本來就模糊到路段。救護是個人傷病，不收"""
    d = json.loads(get('https://service119.tfd.gov.tw/service119/citizenCase/caseList', 20, f't={random.random()}')); out = []
    if 'rows' not in d: raise ValueError('格式變了')
    for r in d['rows'] or []:
        kind = r.get('csKindName') or ''
        if not kind or '救護' in kind: continue
        at = int(D.datetime.strptime(r['inTime'], '%Y/%m/%d %H:%M:%S').replace(tzinfo=TW).timestamp() * 1000)
        a = re.sub(r'\d+(?:之\d+)?[巷弄號鄰].*', '', r.get('csPlaceFuzzy') or '臺北市').strip()
        i = dict(id=f'臺北市{at}{a}', city='臺北市', at=at, kind='火災' if '火' in kind else kind, sub=r.get('csCodeName') or '', addr=a, n=0, st=r.get('caseStatus') or '', url='https://service119.tfd.gov.tw/service119/accCase')
        if r.get('fuzzyAble') == 'Y' and r.get('fuzzyX'): i['x'], i['y'] = wgs(r['fuzzyX'], r['fuzzyY'])
        out.append(i)
    return out

NUM = dict(zip('一二三四五六七八九', '123456789'))
def way(s):
    """國道一號高架、國道１號、台６１線，寫法統一"""
    s = unicodedata.normalize('NFKC', s).replace('臺', '台'); m = re.search(r'國道\s*(十|[一二三四五六七八九]|\d+)\s*(號|甲)|台\s*\d+\s*[甲乙丙丁]?線?', s)
    if not m: return ''
    if m[1]: return '國道' + ('10' if m[1] == '十' else NUM.get(m[1], m[1])) + m[2]
    r = re.sub(r'\s', '', m[0]); return r if r.endswith('線') else r + '線'
def freeway():
    """國道即時事件，高速公路局每分鐘更新；只收事故、災害，不收施工和開放路肩"""
    b = get('https://tisvcloud.freeway.gov.tw/history/motc20/LiveEvents.xml', 20).decode('utf-8', 'replace'); out = []
    if '<LiveEventList' not in b: raise ValueError('格式變了')
    for e in re.findall(r'(?s)<LiveEvent>.*?</LiveEvent>', b):
        g = lambda k: text((re.search(rf'(?s)<{k}>(.*?)</{k}>', e) or [0, ''])[1]); t, sub = g('EventType'), g('EventSubType')
        if t not in ('1', '6'): continue
        km = re.match(r'(\d+)K\+(\d+)', g('StartKM')); xy = re.search(r'POINT\(([\d.]+) ([\d.]+)\)', e); im = re.search(r'(?s)<Impact>\s*<Description>(.*?)</Description>', e)
        a, z = g('SectionStart'), g('SectionEnd')
        i = dict(id='F' + g('EventID'), by='f', at=ms(g('EffectiveTime')), road=way(g('Road')) or g('Road'), up='高架' in g('Road'), dir=g('Direction')[:1], km=int(km[1]) + int(km[2]) / 1000 if km else None,
                 kind={'105': '火燒車', '106': '危險物品事故'}.get(sub) or ('災害' if t == '6' else '事故'), sec=f'{a}到{z}' if a and z and a != z else a, st='', text=g('Description'), im=text(im[1]) if im else '')
        if xy: i['x'], i['y'] = float(xy[1]), float(xy[2])
        out.append(i)
    return out
BAD = re.compile('火燒|起火|火警|爆炸|翻覆|翻車|死亡|命危|OHCA|受困|坍方|落石|土石|坑洞|淹水|積水|遊覽車|危險物|外洩')
def police():
    """警廣即時路況：聽眾、警察、公路單位報進來的事故。很多筆共用同一個預設座標，那種不信"""
    d = json.loads(get('https://rtr.pbs.gov.tw/NMP103_PbsWS/resources/roadData/opendata', 30)); d = d if isinstance(d, list) else next(v for v in d.values() if isinstance(v, list))
    same = collections.Counter((r['x1'], r['y1']) for r in d); out = []
    for r in d:
        c = text(r.get('comment')); kind = r['roadtype']
        if kind not in ('事故', '災變') and not (kind in ('交通障礙', '其他') and BAD.search(c)): continue
        at = int(D.datetime.strptime(r['happendate'] + r['happentime'][:8], '%Y-%m-%d%H:%M:%S').replace(tzinfo=TW).timestamp() * 1000)
        if not 0 <= time.time() * 1000 - at < 432e5: continue
        done = bool(re.search('排除|查正常|查無', c)); c = re.sub(r'\*[^*]*\*|\*+\d{4}\S{0,6}[:：]|[(（]已排除[)）]|[.,，]?通知$', '', c); c = re.sub(r'[A-Z0-9?？]{2,4}-[A-Z0-9?？]{2,4}', '', c)  # 車牌不收
        km = re.search(r'在([\d.]+)公里', c); a = r.get('areaNm') or ''; w = way(a.split('-')[-1])
        i = dict(id='P' + r['UID'], by='p', at=at, road=w, up='高架' in c, dir=(r.get('direction') or '')[:1], km=float(km[1]) if km and w else None, kind='事故' if kind == '事故' else '災害' if kind == '災變' else '路況', bad=bool(BAD.search(c)), area='' if w else a.replace('-', ''), st='已排除' if done else '', text=re.sub(r'^[.\s]+', '', c)[:160], src=re.sub(r'\d+', '', r.get('srcdetail') or ''))
        if same[r['x1'], r['y1']] < 3: i['x'], i['y'] = float(r['x1']), float(r['y1'])
        out.append(i)
    return out
def rail():
    """臺鐵路線運行狀態：平常每條線都寫「全線正常運行」，出狀況才會有內容"""
    b = get('https://www.railway.gov.tw/tra-tip-web/tip/tip007/tip711/blockList', 20).decode('utf-8', 'replace'); out = []
    if '路線運行狀態' not in b or '全線正常運行' not in b and 'itinerary-controls' not in b: raise ValueError('格式變了')
    for t in re.findall(r'(?s)<table class="itinerary-controls[^>]*>(.*?)</table>', b):
        for r in re.findall(r'(?s)<tr[^>]*>(.*?)</tr>', t):
            c = [text(x) for x in re.findall(r'(?s)<td[^>]*>(.*?)</td>', r)]
            if len(c) < 3 or not c[1]: continue
            m = re.search(r'(\d{4})/(\d\d)/(\d\d)(?:\D+(\d\d):(\d\d))?', c[0]); now = D.datetime.now(TW)
            at = D.datetime(int(m[1]), int(m[2]), int(m[3]), int(m[4] or 0), int(m[5] or 0), tzinfo=TW) if m else now
            out.append(dict(id='T' + '|'.join(c[:3]), by='t', at=int(min(at, now).timestamp() * 1000), sec=c[1], why=c[2], text='，'.join(c[3:])[:200]))
    return out
def trends():
    """Google 搜尋趨勢：很多人同時在查什麼。只留關鍵字和熱度，不收附帶的媒體標題"""
    b = get('https://trends.google.com/trending/rss?geo=TW').decode('utf-8', 'replace'); out = []
    if '<rss' not in b: raise ValueError('格式變了')
    for e in re.findall(r'(?s)<item>.*?</item>', b):
        g = lambda k: text((re.search(rf'(?s)<{k}>(.*?)</{k}>', e) or [0, ''])[1])
        out.append(dict(id=g('title'), title=g('title'), n=int(re.sub(r'\D', '', g('ht:approx_traffic')) or 0), at=ms(g('pubDate'))))
    return out
JOBS = [('NCDR 防災通報', 'cap', cap), ('氣象署地震報告', 'quake', quake), ('國道即時事件', 'road', freeway), ('警廣路況', 'road', police), ('臺鐵行車狀況', 'rail', rail), ('臺北市消防局', 'fd', taipei), ('Google 搜尋趨勢', 'hot', trends), ('NASA 熱點', 'fire', fire)] + [(c + '消防局', 'fd', lambda c=c, u=u: fd(c, u)) for c, u in FD]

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
    with ThreadPoolExecutor(14) as e:
        for (name, key, _), v in e.map(one, JOBS):
            src[name] = now if v is not None else old.get('src', {}).get(name, 0)
            if v is not None: got.setdefault(key, []).extend(v); print(name, len(v))
    if not got: sys.exit('全部來源都沒查到，保留上一輪')
    def keep(key, cap_):
        d = {i['id']: i for i in old.get(key, []) if now - i['at'] < 864e5}
        for i in got.get(key, []): d[i['id']] = track(d.get(i['id']), i, now) if key == 'fd' else i
        if key == 'road' and src['國道即時事件'] == now:  # 國道事件處理完就會從清單消失
            live = {i['id'] for i in got.get(key, [])}
            for i in d.values():
                if i['by'] == 'f' and i['id'] not in live: i['st'] = '已排除'
        return sorted(d.values(), key=lambda i: -i['at'])[:cap_]
    out = dict(at=now, src=src, cap=keep('cap', 300), quake=keep('quake', 20), fd=keep('fd', 300), road=keep('road', 300), rail=got.get('rail', old.get('rail', []) if now - src['臺鐵行車狀況'] < 36e5 else []), hot=keep('hot', 60), fire=got.get('fire', old.get('fire', [])), news=[])
    json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('通報', len(out['cap']), '消防案件', len(out['fd']), '路況', len(out['road']), '熱點', len(out['fire']), os.path.getsize(dst), 'bytes')
if __name__ == '__main__': cloud(sys.argv[1], sys.argv[2])
