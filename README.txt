SavoryOps User App
==================

Customer-facing Expo (React Native) app for SavoryOps.

Requirements
------------
  - Node.js (LTS recommended)
  - npm
  - For device testing: Expo Go or a dev build; Android Studio / Xcode as needed

Setup
-----
  1. Install dependencies:
       npm install

  2. Environment / API URL:
       - Set the API base URL in "app.json" under "expo" → "extra" → "BACKEND_URL"
         (no trailing slash unless your API expects it).
         The app uses Constants.expoConfig.extra.BACKEND_URL in code.

  3. Start the dev server:
       npm start

     Platform shortcuts (from the same project folder):
       npm run android
       npm run ios
       npm run web

Notes
-----
  - The app reads BACKEND_URL from app.json ("expo" → "extra" → "BACKEND_URL").
    Keep app.json aligned with your API for local development.
  - Android config allows cleartext HTTP for development (see app.json and
    expo-build-properties). Use HTTPS for production backends when possible.

License
-------
  MIT (see package.json).
