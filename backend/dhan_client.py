import os
import requests
from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path(__file__).resolve().parent / '.env')
load_dotenv(Path(__file__).resolve().parent.parent / '.env')
BASE = 'https://api.dhan.co/v2'
MARKETS = {
    'NIFTY': {'UnderlyingScrip': int(os.getenv('NIFTY_SECURITY_ID', '13')), 'UnderlyingSeg': 'IDX_I'},
    'SENSEX': {'UnderlyingScrip': int(os.getenv('SENSEX_SECURITY_ID', '51')), 'UnderlyingSeg': 'IDX_I'},
}

class DhanError(Exception):
    pass

def post(path, payload):
    token = os.getenv('DHAN_ACCESS_TOKEN')
    client = os.getenv('DHAN_CLIENT_ID')
    if not token or not client:
        raise DhanError('Missing DHAN_ACCESS_TOKEN or DHAN_CLIENT_ID in .env')
    try:
        r = requests.post(BASE + '/' + path, json=payload, headers={
            'access-token': token, 'client-id': client, 'Content-Type': 'application/json', 'Accept': 'application/json'
        }, timeout=20)
    except requests.RequestException as exc:
        raise DhanError('Dhan network request failed') from exc
    if not r.ok:
        raise DhanError(f'Dhan {path} returned HTTP {r.status_code}; verify access, IDs and endpoint')
    try:
        obj = r.json()
    except ValueError as exc:
        raise DhanError('Dhan returned non-JSON response') from exc
    if not isinstance(obj, dict) or obj.get('status') == 'failure':
        raise DhanError(f'Dhan {path} returned an API error: {str(obj)[:300]}')
    return obj

def expiries(market):
    data = post('optionchain/expirylist', MARKETS[market])
    result = data.get('data')
    if not isinstance(result, list):
        raise DhanError('Expiry response did not contain a list')
    return [v for v in result if isinstance(v, str)]

def chain(market, expiry):
    payload = {**MARKETS[market], 'Expiry': expiry}
    data = post('optionchain', payload)
    content = data.get('data')
    if not isinstance(content, dict) or not isinstance(content.get('oc'), dict) or not content['oc']:
        raise DhanError('Option chain response missing data.oc')
    return data
