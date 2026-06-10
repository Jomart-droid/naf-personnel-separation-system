MAILJET SETUP FOR APPLICANT EMAIL VERIFICATION

1. Open backend/.env
2. Set:

MAIL_PROVIDER=mailjet
MAIL_DEFAULT_SENDER=jomart.pro11@gmail.com
MAILJET_API_KEY=PASTE_YOUR_MAILJET_API_KEY_HERE
MAILJET_SECRET_KEY=PASTE_YOUR_MAILJET_SECRET_KEY_HERE
APP_BASE_URL=http://localhost:5173

3. In Mailjet, verify the sender email: jomart.pro11@gmail.com
4. Restart backend:
   python main.py

Important:
- MAILJET_API_KEY is the Mailjet public/API key.
- MAILJET_SECRET_KEY is the Mailjet secret/private key.
- Do not put quotes around the keys.
- Do not add spaces before or after '='.
