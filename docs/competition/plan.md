# Plan: НОИТ 2026/2027 (and the past tournament „Джон Атанасов“)

The project's name is **InkSpace** (see "Name" below).

## НОИТ 2026/2027: what is next

Source: „Регламент на НОИТ 2026-2027“. Category **XI–XII, Разпределени приложения**
(protocol 6е). The idea is registered on edusoft.fmi.uni-sofia.bg.

| Date          | What                                                                                                                                   |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| by 15.12.2026 | The school committee checks the registration: bring a printout of the annotation                                                       |
| by 25.02.2027 | The documentation (Приложение 1) and the declarations (Приложение 2 or 3, and 4) on paper to the school committee                      |
| ~22.02.2027   | The site online and the test accounts working (at least a week before the regional round), **until 11.06.2027**                        |
| by 01.03.2027 | Upload to edusoft: the archive from `node scripts/pack-noit.mjs`, the AI declaration (Приложение 5) with `AI/`, a scan of Приложение 4 |
| by 06.03.2027 | Regional round: public defence                                                                                                         |
| 17.04.2027    | The list of projects in the national round                                                                                             |
| 08.05.2027    | National round: a one-hour **test** (50 % of the result) and a **20-minute defence** with questions                                    |

What changed from the tournament:

- **Приложение 5, the AI declaration, is new and mandatory.** Using AI without the detailed
  description, or with gaps that stop it being checked, disqualifies the project. It is in
  `AI/README.md`: fill in every `[попълнете]`, sign, and keep `AI/evidence` current
  (`node scripts/ai-evidence.mjs`).
- **The archive has a fixed structure** (Приложение 1). `scripts/pack-noit.mjs` builds it and
  refuses when a required document is missing; `user-guide.pdf`, the presentation and the demo
  video are given to it as options.
- **The documentation** is a PDF named by the registration number: A4, Times New Roman 12, 1.5
  lines, sections 1–4.7, and for each author the three names, ЕГН, phone, email, school and
  class. There is no five-page limit.
- **Test accounts for every role** (owner, editor, viewer): `docs/online-addresses.md`. The
  editor and viewer accounts still have to be made on inkspace.app.
- **Half of the result is a test** on IT: the syllabus and a sample test appear on the site by
  21.12.2026.

The rest of this file is the plan for the tournament „Джон Атанасов“ (4–6.12.2026). Its scoring
notes are the same as НОИТ's protocol 6е.

## The competition in short

Source: the official regulation for 2025/2026 (MON, „Регламент на НЕТИТ“, 24.10.2025) and
MON's schedule for 2026/2027 (Заповед РД09-3344/31.08.2026). The 2026/2027 regulation was
not published yet; check the host school's site for changes.

|                        |                                                                                                                                                                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| When, where            | **4–6 December 2026, Sofia** (MON schedule)                                                                                                                                                                                             |
| Category               | **XI–XII клас – Разпределени приложения** (both authors in XI–XII)                                                                                                                                                                      |
| Registration           | On the host school's website, in Bulgarian. Last year it closed 4 days before the tournament, so expect **about 30 November**. No late registrations. Names, supervisor and school must be exactly right (they go on the certificates). |
| Before the tournament  | Upload source code, executable, documentation and presentation to a shared link (Google Drive etc.) for the jury. **Source code is mandatory.**                                                                                         |
| Online                 | The site must be **published and working from registration until the end of the national round**, with **test accounts for every role** (and every access level).                                                                       |
| Folder handed in       | USB stick with the final version; documentation of **up to 5 A4 sheets** and an **advertising leaflet** in separate pockets; the **declaration** of licensed/free software (Приложение 4).                                              |
| Before that, at school | The consent declaration (Приложение 2, or 3 for 16+) to the school's director.                                                                                                                                                          |
| Defence                | **15 minutes including the jury's questions**, both authors present, with ID. Bring a laptop or the project on a USB stick.                                                                                                             |
| Licence                | The product is given to education under **GNU GPL** (Приложение 4); ours is GPL v3 already.                                                                                                                                             |
| Not allowed            | Projects that won 1st–3rd at an earlier MON national competition (not us).                                                                                                                                                              |

### How "Разпределени приложения" is scored (100 points)

- **Общи характеристики – 20**: originality of the topic or solution; clear, complex and
  significant goals; complete functionality; finished, reliable, up to date; applicability;
  new technologies or new uses of them.
- **Проектиране – 25**: technologies chosen and used well; architecture (well-structured layers
  and modules, presentation separate from business logic, stable and secure, efficient); UI/UX
  (clear navigation, aesthetics, interaction).
- **Реализация – 35**: code quality (naming, order and readability, comments, standards, data
  protection, valid code, efficient use of resources); system quality (speed, easy installation
  and use, stability and security against common attacks, handling errors and the unexpected,
  **version control**, **automated testing**); UI/UX (layout, own components and design, easy
  reading and input, correct Bulgarian, compatibility, screen sizes, colour modes).
- **Представяне и защита – 20**: **evidence from testing**, **user documentation**, a
  well-structured description of the system, **advertising materials**, the presentation
  (behaviour, keeping to time, focus on what matters), the defence (answers, arguments).

## Where the project already stands, criterion by criterion

| Criterion                      | What we can show                                                                                                                                                                                                                                                       | Gap → action                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Originality, significance      | Draw, speak or answer questions and get a real, **accessible** site; for people who cannot code or cannot use a mouse; the European Accessibility Act made accessible sites a legal duty for many businesses from June 2025                                            | Say it in one sentence everywhere (leaflet, doc, first slide) |
| Complete functionality         | Sketch → blocks, editor, wizard, templates, voice, paint, photos of paper sketches, blog, forms, visits, domains, teams, rooms, publishing, ZIP                                                                                                                        | Freeze features by 24.11; fix only bugs after                 |
| New technologies               | Shape recognition ($P, ShortStraw, XY-cut), computer vision (OpenCV), speech, AI assistant, hand tracking, Docker, on-demand TLS                                                                                                                                       | Show 2–3 of these live, not all                               |
| Architecture                   | Monorepo: studio (React) ↔ REST API (Fastify, OpenAPI contract) ↔ PostgreSQL; separate runtime for published sites; build compiler; deploy adapters; vision and agent services; operations with inverses as the only way to change a page                              | One architecture diagram in the doc and on a slide            |
| Security                       | Owner/editor/viewer roles checked on every request, sessions and Supabase tokens, login and report limits, SSRF-safe webhooks and link checks, on-demand TLS only for our names, path-traversal guards, secrets scanning (gitleaks), GDPR-style deletion of one's data | List them in 4.4/4.5; be ready for "how do you stop X?"       |
| Errors, stability              | Version conflicts resolved by the user, offline saving, mock recovery, error pages                                                                                                                                                                                     | —                                                             |
| Version control                | Git + GitHub, PRs with reviews, ~410 commits by both authors, CI                                                                                                                                                                                                       | Screenshot of the PR/CI history for the slides                |
| Automated testing              | ~2,500 automated tests: unit, integration (real PostgreSQL), browser tests with axe on every route, accessibility, licences, nightly recognizer accuracy                                                                                                               | **Test evidence page** (numbers, what is covered, a CI run)   |
| UI/UX, Bulgarian, colour modes | Bulgarian UI by translation keys, plain-language mode, dark theme, high contrast, large mode, 320 px phones, WCAG 2.2 AA                                                                                                                                               | A Bulgarian proofreading pass of the UI texts (A)             |
| User documentation             | In-app help (/help, 12 articles), accessibility statement                                                                                                                                                                                                              | A short printed **user guide** section (in the doc, 4.6)      |
| Advertising material           | —                                                                                                                                                                                                                                                                      | **Leaflet** (диплянка), see below                             |
| Presentation, defence          | Demo video of making a site                                                                                                                                                                                                                                            | 15-minute script, rehearsed twice, with a backup video        |

## Deliverables and owners

| What                                                                                                                                                                                                              | Who                     | By    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ----- |
| Agree on the name; rename in the app (logo, landing: A; rest: B)                                                                                                                                                  | A + B                   | 19.11 |
| Find the host school's site; **register** (name, short description, authors, supervisor)                                                                                                                          | B                       | 20.11 |
| Consent declarations (Приложение 2 or 3) to the school's director                                                                                                                                                 | both                    | 20.11 |
| Server, domain, Supabase, email online (docs/hosting.md)                                                                                                                                                          | B                       | 22.11 |
| **Test account** on the live site: one, `test@inkspace.bg` / `InkSpace-Test-2026`. InkSpace has one role, user (owner of their own sites, so it may do all an owner, editor and viewer may); a visitor needs none | B                       | 22.11 |
| Merge open work (#80; #49 only if it is finished and tested), then **feature freeze**                                                                                                                             | A + B                   | 24.11 |
| Bulgarian proofreading of the studio's texts                                                                                                                                                                      | A                       | 25.11 |
| **User testing**: 4–6 people (classmates, a teacher, ideally someone who uses a screen reader or cannot use a mouse) with docs/user-testing; fill docs/user-testing/results.md and section 4.7                    | both                    | 27.11 |
| **Documentation** (≤5 A4, Times New Roman 12, 1.5 lines, sections of Приложение 1, file named like the project)                                                                                                   | draft: B; A's parts: A  | 26.11 |
| **Leaflet** (A4, folded in three)                                                                                                                                                                                 | B draft, A design check | 26.11 |
| Test evidence (numbers, a green CI run, axe results)                                                                                                                                                              | B                       | 26.11 |
| Declaration Приложение 4, signed by each author                                                                                                                                                                   | both                    | 27.11 |
| Upload: source code (ZIP of the repository), documentation, presentation, link to the live site → shared link                                                                                                     | B                       | 28.11 |
| Presentation (8–10 slides) and the defence script                                                                                                                                                                 | both                    | 1.12  |
| Two rehearsals with a timer (≤10 min talking, ≥5 min for questions)                                                                                                                                               | both                    | 3.12  |
| Folder: USB stick, printed documentation, leaflet, declarations                                                                                                                                                   | both                    | 3.12  |

## The files

- `docs/competition/Inkspace.docx` (and `Inkspace.pdf`): the documentation (5 A4 pages,
  Приложение 1). Fill in the domain. There is one test account (`test@inkspace.bg`): owner,
  editor and viewer are joined in the role „потребител“. Keep it at five
  pages: check with "Print preview".
- `docs/competition/Inkspace-декларация.docx`: Приложение 4, one page per author. Name the tool
  that made the start page's illustrations.
- The leaflet (PDF, A4 landscape, printed on both sides and folded in three) and the sources of
  all three (screenshots, diagram, generators) are in B's `~/Documents/skitsnik-turnir/`; they
  go to the shared upload folder.
- Still to make: the presentation (8–10 slides) and the consent declarations (Приложение 2 or 3,
  from the regulation).

## The defence (15 minutes)

The script with timings, the shot list of the demo video and the jury's likely questions with
short answers: [defence.md](defence.md).

1. The problem (1 min): who cannot make an accessible site today, and why it matters now.
2. Live demo (6 min): draw a page → blocks → texts and a photo → theme → publish → open the
   site on a phone; switch on high contrast and use the keyboard only for one step.
3. How it works (2 min): the architecture diagram; the recognizer in one picture.
4. Quality (1 min): tests, CI, accessibility checks, security.
5. Questions (5 min). Expect: why these technologies; how the recognizer decides; how you stop
   attacks; what happens with many users; who did what; **how you used AI tools**.

If the network fails: the demo video (`~/Videos`) and the studio in demo mode on the laptop
(`pnpm dev`, no server needed).

## Honesty about tools

The declaration (Приложение 4) asks which tools were used and whether the code is the
authors' own. We used AI coding assistants (Claude Code) throughout. Name them in the
declaration and in section 4.5 of the documentation, and be ready to explain any part of the
code at the defence. Every third-party library is open source and listed by
`pnpm check:licences`.

## After the tournament: НОИТ 2027

Taking part here does not stop the project from entering НОИТ: НОИТ only excludes projects that
were already in a НОИТ national round. Last year the НОИТ project idea had to be registered by
**12 December**, so register it right after the tournament. НОИТ also wants the site online
until a month after its final (May–June 2027): keep the server paid for after the AWS free
plan ends.

## Name

**Inkspace**: the name the project is registered with. The working name until 28.11 was
Скицник.
