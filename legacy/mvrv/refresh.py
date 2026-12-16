import datetime as dt, subprocess, json, pathlib, math
path = pathlib.Path(__file__).resolve().parents[2] / 'output/mvrv/btc.json'
today = dt.datetime.now(dt.timezone.utc).date()
url = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=CapMVRVCur,CapMrktCurUSD,SplyCur&page_size=10000&start_time=2010-07-18'
raw = subprocess.check_output(['curl','-fsSL','--max-time','45',url])
rows = []
for item in json.loads(raw)['data']:
    date = dt.date.fromisoformat(item['time'][:10])
    if date >= today: break
    if not all(item.get(k) for k in ('CapMrktCurUSD','CapMVRVCur','SplyCur')): continue
    m, ratio, supply = map(float,(item['CapMrktCurUSD'],item['CapMVRVCur'],item['SplyCur']))
    if not all(math.isfinite(x) and x>0 for x in (m,ratio,supply)): raise ValueError(date)
    rows.append([str(date),m,m/ratio,supply])
if len(rows)<5700 or rows[0][0]!='2010-07-18': raise ValueError('Incomplete history')
if path.exists():
    old=json.loads(path.read_text())['rows']
    if not {x[0] for x in old}.issubset({x[0] for x in rows}): raise ValueError('Missing dates')
temp=path.with_suffix('.tmp')
temp.write_text(json.dumps(dict(updated=dt.datetime.now(dt.timezone.utc).isoformat(),rows=rows),separators=(',',':')))
temp.replace(path)
print(len(rows),rows[-1])
