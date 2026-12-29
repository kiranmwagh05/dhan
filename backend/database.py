import json
import math
import sqlite3
from datetime import datetime, timezone, timedelta
from pathlib import Path

DB = Path(__file__).resolve().parent / 'dhan.db'

def connect():
    c = sqlite3.connect(DB, timeout=10)
    c.row_factory = sqlite3.Row
    c.execute('PRAGMA busy_timeout=5000')
    return c

def init():
    with connect() as c:
        c.execute('''CREATE TABLE IF NOT EXISTS captures (
          id INTEGER PRIMARY KEY, market TEXT NOT NULL, expiry TEXT NOT NULL,
          captured_at TEXT NOT NULL, spot REAL NOT NULL, atm REAL NOT NULL,
          payload TEXT NOT NULL)''')
        c.execute('''CREATE TABLE IF NOT EXISTS contracts (
          capture_id INTEGER NOT NULL, strike REAL NOT NULL, side TEXT NOT NULL,
          ltp REAL, oi REAL, volume REAL, iv REAL, previous_oi REAL,
          PRIMARY KEY(capture_id, strike, side))''')
        c.execute('CREATE INDEX IF NOT EXISTS captures_lookup ON captures(market,expiry,captured_at)')

def selected(data, radius=10):
    body = data.get('data', {})
    spot = body.get('last_price')
    oc = body.get('oc', {})
    if not isinstance(spot, (int, float)) or not math.isfinite(spot) or not isinstance(oc, dict):
        raise ValueError('Missing valid underlying spot or strikes')
    strikes = sorted(set(float(k) for k in oc if math.isfinite(float(k))))
    if not strikes:
        raise ValueError('No valid strikes')
    ix = min(range(len(strikes)), key=lambda i: abs(strikes[i]-spot))
    return spot, strikes[ix], strikes[max(0,ix-radius):ix+radius+1]

def save(market, expiry, payload):
    spot, atm, strikes = selected(payload)
    oc = payload['data']['oc']
    stamp = datetime.now(timezone.utc).isoformat()
    with connect() as c:
        cur = c.execute('INSERT INTO captures(market,expiry,captured_at,spot,atm,payload) VALUES(?,?,?,?,?,?)',
                        (market,expiry,stamp,spot,atm,json.dumps(payload)))
        cid = cur.lastrowid
        for strike in strikes:
            item = oc.get(f'{strike:g}', {})
            for side in ('ce','pe'):
                opt = item.get(side)
                if not isinstance(opt, dict):
                    continue
                c.execute('''INSERT INTO contracts(capture_id,strike,side,ltp,oi,volume,iv,previous_oi)
                  VALUES(?,?,?,?,?,?,?,?)''', (cid,strike,side.upper(),opt.get('last_price'),opt.get('oi'),
                  opt.get('volume'),opt.get('implied_volatility'),opt.get('previous_oi')))
    return {'snapshot_id':cid,'captured_at':stamp,'atm':atm,'strike_count':len(strikes)}

def history(market, expiry, minutes):
    cutoff = (datetime.now(timezone.utc)-timedelta(minutes=minutes)).isoformat()
    with connect() as c:
        rows = c.execute('''SELECT a.id snapshot_id,a.captured_at,a.spot spot_price,a.atm atm_strike,
           b.strike,b.side option_type,b.ltp,b.oi,b.volume FROM captures a JOIN contracts b ON a.id=b.capture_id
           WHERE a.market=? AND a.expiry=? AND a.captured_at>=? ORDER BY a.id,b.strike''',
           (market,expiry,cutoff)).fetchall()
    return [dict(r) for r in rows]

def summaries(market, expiry, minutes):
    rows = history(market,expiry,minutes)
    groups = {}
    for r in rows:
        g = groups.setdefault(r['snapshot_id'], {'snapshot_id':r['snapshot_id'], 'timestamp':r['captured_at'],
            'spot':r['spot_price'], 'atm':r['atm_strike'], 'ce_oi':0,'pe_oi':0,'ce_volume':0,'pe_volume':0})
        side = r['option_type'].lower()
        g[side+'_oi'] += r['oi'] or 0
        g[side+'_volume'] += r['volume'] or 0
    result = list(groups.values())
    for i,g in enumerate(result):
        g['pcr'] = round(g['pe_oi']/g['ce_oi'],4) if g['ce_oi'] else None
        g['ce_oi_change'] = None if i == 0 else g['ce_oi']-result[i-1]['ce_oi']
        g['pe_oi_change'] = None if i == 0 else g['pe_oi']-result[i-1]['pe_oi']
    return result

def cvd_history(market, expiry, strike, side, minutes):
    """Price-tick signed volume proxy; not exchange-reported aggressor delta."""
    cutoff = (datetime.now(timezone.utc)-timedelta(minutes=minutes)).isoformat()
    with connect() as c:
        rows = c.execute('''SELECT a.id,a.captured_at,b.ltp,b.volume FROM captures a
            JOIN contracts b ON a.id=b.capture_id
            WHERE a.market=? AND a.expiry=? AND b.strike=? AND b.side=?
              AND a.captured_at>=? ORDER BY a.id''',
            (market,expiry,strike,side,cutoff)).fetchall()
    output=[]
    previous=None
    last_direction=0
    cvd=0.0
    for r in rows:
        price=r['ltp']; volume=r['volume']
        if price is None or volume is None:
            continue
        price=float(price); volume=float(volume)
        if not math.isfinite(price) or not math.isfinite(volume) or volume<0:
            continue
        if previous is None:
            previous=(price,volume)
            continue
        prior_price,prior_volume=previous
        previous=(price,volume)
        if volume<prior_volume:  # reset, exchange/session rollover, or inconsistent feed
            last_direction=0
            continue
        increment=volume-prior_volume
        if price>prior_price: last_direction=1
        elif price<prior_price: last_direction=-1
        delta=increment*last_direction
        cvd+=delta
        output.append({'timestamp':r['captured_at'],'snapshot_id':r['id'],
                       'price':price,'volume_increment':increment,
                       'estimated_delta':delta,'estimated_cvd':cvd})
    return output
