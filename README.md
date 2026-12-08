# आपणो अलीशेर – Rajpura Candidate Website

A Hindi (Devanagari) campaign website for a sarpanch candidate in Gram Panchayat Rajpura, Churu district, Rajasthan.

**Live:** https://alisher-rajpura.netlify.app (the live address currently shows a "coming soon" page; the full site is in [`site/`](site/))

## Features
- Mobile-first single-page layout in Hindi, with locally hosted Baloo and Mukta Devanagari fonts
- Sections: intro (परिचय), why me (क्यों मैं), pledges (संकल्प), vote, photo gallery, personalities, Hero of the Month, register a problem (समस्या दर्ज करें), solutions, helpline, government schemes (योजनाएँ), contact
- Problem-registration form that sends submissions to a Google Apps Script web app backed by Google Sheets (with a Google Forms fallback)
- **Live dashboard** ([`site/dashboard.html`](site/dashboard.html)): counts of registered problems by ward (all 17 wards), by type and by status (resolved / in progress / pending), refreshed automatically. It shows only counts, never names, phone numbers or photos.
- WhatsApp contact buttons

## Tech
Static HTML, CSS and JavaScript; Google Apps Script backend (`upload_webapp.gs`, `create_form.gs`); hosted on Netlify (`site/_redirects`).

## Configuration (placeholders)
Before deploying your own copy, replace the placeholders:
- `YOUR_GOOGLE_SHEET_ID` in `upload_webapp.gs` and `create_form.gs`
- `YOUR_APPS_SCRIPT_DEPLOYMENT_ID` in `site/index.html` and `site/dashboard.html` (`WEBAPP_URL`)
- The seeded one-time preview codes and the hidden preview path in `upload_webapp.gs` were removed before publishing.
