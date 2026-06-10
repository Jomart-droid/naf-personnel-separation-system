REAL EMAIL VERIFICATION SETUP

Your previous error (WinError 10060) means Gmail SMTP was blocked by your network/firewall.
This build now supports BOTH SMTP and HTTPS email APIs.

BEST FIX WHEN SMTP FAILS:
Use Brevo or SendGrid because they send email over HTTPS port 443.
That is the same port used by normal websites and is rarely blocked.

OPTION A - BREVO RECOMMENDED
1. Create a Brevo account.
2. Verify your sender email/domain.
3. Create an SMTP/API key in Brevo.
4. Open backend/.env.
5. Set:

MAIL_PROVIDER=brevo
MAIL_USERNAME=jomart.pro11@gmail.com
MAIL_DEFAULT_SENDER=jomart.pro11@gmail.com
BREVO_API_KEY=your_brevo_api_key_here

6. Save the file.
7. Restart backend server.
8. Register an applicant and check the email.

OPTION B - SENDGRID
1. Create a SendGrid account.
2. Verify sender email/domain.
3. Create an API key.
4. Open backend/.env.
5. Set:

MAIL_PROVIDER=sendgrid
MAIL_USERNAME=jomart.pro11@gmail.com
MAIL_DEFAULT_SENDER=jomart.pro11@gmail.com
SENDGRID_API_KEY=your_sendgrid_api_key_here

6. Save and restart backend.

OPTION C - GMAIL SMTP
Use only if SMTP ports are allowed.

MAIL_PROVIDER=smtp
MAIL_SERVER=smtp.gmail.com
MAIL_PORT=587
MAIL_USE_TLS=True
MAIL_USE_SSL=False
MAIL_USERNAME=jomart.pro11@gmail.com
MAIL_PASSWORD=your_gmail_app_password
MAIL_DEFAULT_SENDER=jomart.pro11@gmail.com

If 587 fails, try:
MAIL_PORT=465
MAIL_USE_TLS=False
MAIL_USE_SSL=True

IMPORTANT:
- Never share backend/.env.
- After changing .env, restart the backend.
- APP_BASE_URL must point to the frontend URL applicants can open.


ELASTIC EMAIL API OPTION
Use this if SMTP/Brevo/Mailjet gives account or network issues.

backend/.env:
MAIL_PROVIDER=elasticemail
MAIL_DEFAULT_SENDER=jomart.pro11@gmail.com
ELASTICEMAIL_API_KEY=your_elasticemail_api_key_here
APP_BASE_URL=http://localhost:5173

Then restart the backend.
