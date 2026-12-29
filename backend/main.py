import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from dhan_client import MARKETS, DhanError, expiries, chain
from database import init, save, history, summaries

log = logging.getLogger('dhan')
@asynccontextmanager
async def lifespan(app):
    init()
    yield

app = FastAPI(title='Dhan Options Analysis', lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=['http://localhost:5173','http://127.0.0.1:5173'], allow_methods=['GET'], allow_headers=['*'])

def check(market):
    name = market.upper()
    if name not in MARKETS:
        raise HTTPException(400, 'Choose NIFTY or SENSEX')
    return name

@app.get('/health')
def health():
    return {'status':'running','mode':'analysis_only'}

@app.get('/api/expiries/{market}')
def get_expiries(market: str):
    market = check(market)
    try:
        return {'market':market,'expiries':expiries(market)}
    except DhanError as e:
        raise HTTPException(502, str(e)) from e

@app.get('/api/optionchain/{market}')
def get_chain(market: str, expiry: str):
    market = check(market)
    try:
        data = chain(market,expiry)
        saved = save(market,expiry,data)
        return {**data, 'snapshot':saved}
    except DhanError as e:
        raise HTTPException(502, str(e)) from e
    except (ValueError, TypeError, KeyError) as e:
        raise HTTPException(502, f'Invalid option chain payload: {e}') from e
    except Exception as e:
        log.exception('SQLite snapshot failure')
        raise HTTPException(500,'SQLite snapshot failure') from e

@app.get('/api/strike-history/{market}')
def strike_history(market: str, expiry: str, minutes: int = Query(60, ge=1, le=1440)):
    market = check(market)
    return {'market':market,'expiry':expiry,'minutes':minutes,'history':history(market,expiry,minutes)}

@app.get('/api/analysis/{market}')
def analysis(market: str, expiry: str, minutes: int = Query(15, ge=1, le=1440)):
    market = check(market)
    return {'market':market,'expiry':expiry,'minutes':minutes,'history':summaries(market,expiry,minutes)}

@app.get('/api/history/{market}')
def recent(market: str, limit: int = Query(100,ge=1,le=1000)):
    market = check(market)
    from database import connect
    with connect() as c:
        rows = c.execute('SELECT id,market,expiry,captured_at,spot,atm FROM captures WHERE market=? ORDER BY id DESC LIMIT ?', (market,limit)).fetchall()
    return {'market':market,'snapshots':[dict(x) for x in rows]}

@app.get('/api/cvd/{market}')
def cvd(market: str, expiry: str, strike: float, side: str = 'CE', minutes: int = Query(60, ge=1, le=1440)):
    market=check(market)
    side=side.upper()
    if side not in ('CE','PE'):
        raise HTTPException(400,'side must be CE or PE')
    from database import cvd_history
    return {'market':market,'expiry':expiry,'strike':strike,'side':side,
            'minutes':minutes,'method':'estimated_tick_rule_snapshot_volume',
            'history':cvd_history(market,expiry,strike,side,minutes)}
