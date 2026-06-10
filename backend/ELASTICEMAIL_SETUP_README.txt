ELASTIC EMAIL SETUP FOR APPLICANT EMAIL VERIFICATION

1. Create/login to Elastic Email.
2. Verify your sender email address: jomart.pro11@gmail.com (or your chosen sender).
3. Generate an API key from Elastic Email account settings.
4. Open backend/.env and set:

MAIL_PROVIDER=elasticemail
MAIL_DEFAULT_SENDER=jomart.pro11@gmail.com
MAIL_SENDER_NAME=NAF Personnel Separation System
ELASTICEMAIL_API_KEY=PASTE_YOUR_ELASTICEMAIL_API_KEY_HERE
APP_BASE_URL=http://localhost:5173

5. Replace PASTE_YOUR_ELASTICEMAIL_API_KEY_HERE with your real Elastic Email API key.
6. Restart the backend after editing .env:

python main.py

Notes:
- Do not put quotes around the API key.
- Do not share backend/.env publicly.
- When deployed, change APP_BASE_URL to your real frontend URL/domain.
