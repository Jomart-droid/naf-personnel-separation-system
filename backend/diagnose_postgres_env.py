from pathlib import Path
from urllib.parse import urlparse
from dotenv import load_dotenv
import os, sys

BASE = Path(__file__).resolve().parent
load_dotenv(BASE / '.env')
url = (os.getenv('DATABASE_URL') or '').strip()
print('DATABASE_URL loaded:', url.replace(urlparse(url).password or '', '***') if url else '(missing)')
if not url:
    sys.exit('ERROR: DATABASE_URL is missing from backend/.env')
if 'DB_POOL_SIZE' in url or '\n' in url:
    sys.exit('ERROR: DATABASE_URL appears malformed. DB_POOL_SIZE must be on a separate line.')
parsed = urlparse(url.replace('postgresql+psycopg2://', 'postgresql://'))
print('Database host:', parsed.hostname)
print('Database port:', parsed.port)
print('Database name:', (parsed.path or '').lstrip('/'))
if not parsed.hostname or not parsed.path or '@' not in url:
    sys.exit('ERROR: DATABASE_URL is not in the expected format.')
print('Environment format looks OK.')
