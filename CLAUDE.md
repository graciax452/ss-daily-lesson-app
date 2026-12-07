# ss-daily-lesson-app (lesson tracker)

`app.js` + `style.css`, loaded as-is into the speakshona.com community (FluentCommunity) through jsDelivr. No build step.

**This repo is public:** never write secrets, private links or member details into it.

**[TESTING.md](TESTING.md)** covers tests, known bug traps, page fixtures and the CDN.

- Reads lesson content from `https://mazwi.app/lessons.json` (built in the mazwi repo) and shares mazwi's Supabase project.
- Page selectors come from real markup in `test/fixtures/`. If a selector fails live but passes tests, capture the markup again.
- Days are the learner's local days, never UTC.
- Test: `npm test` (also runs before every push).
- The site normally loads `@main`: after a push, run `scripts/verify-cdn.sh $(git rev-parse HEAD)`. Pin a commit only while testing many changes quickly.
