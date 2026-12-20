# Bazar Shodai — portfolio demo

Restores the original React phone storefront with a working Node/Express API and MongoDB. Catalog examples are seeded once; browser-scoped demo orders are saved for up to 30 days. There are no real payments, shipping, personal data collection, public product edits, or requirements for an external login/image service.

Build the pinned client using `bash render-build.sh`, set `MONGODB_URI` as a secret and optionally `MONGODB_DATABASE` (default `bazar_shodai_demo`), then run `npm start`. Atlas should use a separate database and a user with only the permissions needed by this demo. The hostname and credentials belong only on the hosting platform.
