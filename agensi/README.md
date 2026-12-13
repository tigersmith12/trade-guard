# Agensi listing kit

Everything needed to list Trade Guard as an Agent Skill on the Agensi marketplace, plus
the tooling that keeps the listing honest.

## What ships and what doesn't

Only `swap-safety-check/` goes into the zip. Everything else here is either listing copy
or tooling, and is never uploaded.

```
agensi/
  swap-safety-check/        ← the skill (3 text files, this is the upload)
  swap-safety-check.zip     ← built artifact, upload this
  SUBMIT.md                 ← every form field, ready to paste
  listing/                  ← logo + 3 screenshots, rendered from real output
  demo/                     ← real audit output used by the screenshots and SUBMIT.md
  build.sh                  ← rebuilds the zip
  check.py                  ← pre-submission validation
  tools/
    sample-run.mjs          ← runs the real audit against a pinned data fixture
    render.py               ← draws the logo and screenshots from demo/
```

## Commands

```bash
bash agensi/build.sh                      # rebuild the upload zip
node agensi/tools/sample-run.mjs          # regenerate demo output from the real code
python3 agensi/tools/render.py            # redraw logo + screenshots
python3 agensi/check.py                   # validate everything before submitting
```

`check.py` needs PyYAML; `render.py` needs Pillow. Neither is a project dependency: they
are authoring tools, not part of the skill.

## Why the demo is generated, not written

The listing screenshots and the "see it in action" copy show real report output. If a
threshold, a title or a verdict changes in `src/`, the listing would otherwise start
lying about what the skill does. Regenerating with `sample-run.mjs` keeps the listing and
the code in sync, and `check.py` fails if exponent notation sneaks back into the output.

`sample-run.mjs` fakes only the network. It imports `src/guard.js` and `src/cli.js`
behaviour directly, so the checks, wording, ordering and thresholds are the real ones.
The pinned fixture reflects plausible market data; the screenshots say "sample" nowhere
they shouldn't, but they are a recorded session, not a live one — worth knowing if anyone
asks how the numbers were produced.

## Submitting

Follow `SUBMIT.md` top to bottom at https://www.agensi.io/dashboard/submit. The form
auto-fills most fields from the SKILL.md frontmatter; `SUBMIT.md` covers what it cannot
infer (name, pricing, permissions, the demo section, FAQ).

Free listing, no payout setup needed. Review is usually 24–48 hours.
