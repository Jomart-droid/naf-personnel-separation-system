"""Simple standard-library load test for production readiness checks.
Usage: python load_test.py http://127.0.0.1:5000 200 20
Args: base_url total_requests concurrency
"""
from concurrent.futures import ThreadPoolExecutor, as_completed
from statistics import mean, median
from time import perf_counter
import json
import sys
import urllib.request

base = sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://127.0.0.1:5000'
total = int(sys.argv[2]) if len(sys.argv) > 2 else 200
concurrency = int(sys.argv[3]) if len(sys.argv) > 3 else 20
url = base + '/api/health/db'

def hit(i):
    start = perf_counter()
    try:
        with urllib.request.urlopen(url, timeout=10) as r:
            body = r.read()
            ok = 200 <= r.status < 300
    except Exception as e:
        return {'ok': False, 'ms': int((perf_counter()-start)*1000), 'error': str(e)}
    return {'ok': ok, 'ms': int((perf_counter()-start)*1000), 'error': ''}

results = []
start_all = perf_counter()
with ThreadPoolExecutor(max_workers=concurrency) as ex:
    for fut in as_completed([ex.submit(hit, i) for i in range(total)]):
        results.append(fut.result())
elapsed = perf_counter() - start_all
lat = [r['ms'] for r in results]
failures = [r for r in results if not r['ok']]
report = {
    'url': url,
    'totalRequests': total,
    'concurrency': concurrency,
    'success': total - len(failures),
    'failures': len(failures),
    'requestsPerSecond': round(total/elapsed, 2),
    'latencyMs': {
        'min': min(lat) if lat else None,
        'avg': round(mean(lat), 2) if lat else None,
        'median': median(lat) if lat else None,
        'max': max(lat) if lat else None,
    },
    'sampleErrors': failures[:5],
}
print(json.dumps(report, indent=2))
