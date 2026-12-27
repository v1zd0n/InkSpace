# Ресурси от трети страни и лицензи

InkSpace е под [GNU GPL v3](../LICENSE). Тук са всички чужди библиотеки, модели, шрифтове,
картини и услуги, които проектът ползва, с лиценза им. Полетата `[попълнете]` трябва да
попълнят авторите, преди архивът да се предаде.

## Библиотеки (npm)

Всички зависимости в production са с лицензи, съвместими с GPL v3. `pnpm check:licences`
(`scripts/check-licences.mjs`) го проверява при всяка промяна в CI. Позволени са MIT, BSD,
ISC, Apache-2.0, MPL-2.0, LGPL, GPL, CC0, Unlicense, BlueOak и Zlib, а SIL OFL 1.1 само за
пакетите с шрифтове `@fontsource/*`. Пълният списък с версиите е в `pnpm-lock.yaml`, а
`pnpm licenses list --prod` го показва с лицензите.

Основните: React (MIT), React Router (MIT), Vite (MIT), Zustand (MIT), i18next (MIT), dnd-kit
(MIT), TipTap и ProseMirror (MIT), MSW (MIT), Fastify (MIT), Zod (MIT), Drizzle ORM
(Apache-2.0), sharp (Apache-2.0), nodemailer (MIT-0), Supabase JS (MIT), MediaPipe Tasks
(Apache-2.0), Lucide (ISC), Vitest (MIT), Playwright (Apache-2.0), axe-core (MPL-2.0),
fast-check (MIT).

## Библиотеки (Python, `services/vision`)

FastAPI (MIT), Starlette (BSD-3-Clause), Uvicorn (BSD-3-Clause), Pydantic (MIT), NumPy
(BSD-3-Clause), OpenCV `opencv-python-headless` (Apache-2.0), python-multipart (Apache-2.0),
opentelemetry-api (Apache-2.0) и зависимостите им (MIT, BSD, PSF). Точните версии са в
`services/vision/requirements.txt`.

## Шрифтове

23 шрифта с кирилица, всички под SIL Open Font License 1.1, от пакетите `@fontsource/*`.
Сервират се от самия сайт. Списък и условия: [fonts.md](fonts.md).

## Модели и данни

| Ресурс                                      | Лиценз              | За какво                                |
| ------------------------------------------- | ------------------- | --------------------------------------- |
| MediaPipe Hand Landmarker и Face Landmarker | Apache-2.0          | рисуване с ръката, настроение от лицето |
| U-2-NetP (`u2netp.onnx`, през rembg)        | Apache-2.0          | изрязване на фона на картините          |
| образците за $P (`packages/sketch`)         | собствени           | разпознаване на рисунки                 |
| набор за точност (`docs/accuracy`)          | собствен, генериран | мерене на разпознаването                |

## Външни услуги

| Услуга              | За какво                                | Условия                                                                                     |
| ------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------- |
| Groq (gpt-oss-120b) | разговор с охлюва, сайт от идея         | безплатен план, ключ само на сървъра; моделът е Apache-2.0                                  |
| Google Gemini       | резервен модел за охлюва (по избор)     | безплатен план, ключ само на сървъра                                                        |
| Ollama (локално)    | модел на собствения компютър (по избор) | MIT; моделите с техните лицензи                                                             |
| AI Horde            | рисуване на картините на сайтовете      | безплатна общностна услуга; моделите (Deliberate, Dreamshaper) са под CreativeML OpenRAIL-M |
| Supabase            | вход, профили, приятели, стаи           | безплатен план                                                                              |
| Cloudflare          | DNS, прокси, Workers за сайтовете       | безплатен план                                                                              |
| AWS Lightsail       | сървърът                                | платен                                                                                      |
| Stripe              | плащания в магазините на сайтовете      | тестов режим за демонстрацията                                                              |

## Картини, икони, видео

| Файлове                                      | Произход                                                        | Лиценз                                               |
| -------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------- |
| `apps/studio/src/art/icons` (77)             | нарисувани листове с икони, изрязани от авторите                | [попълнете: инструмент]; GPL v3 като част от проекта |
| `apps/studio/src/landing/media/atelier` (40) | генерирани с ИИ на магента, изрязани и обработени от авторите   | [попълнете: инструмент]; GPL v3                      |
| `apps/studio/src/art/snail` (stills, clips)  | генерирани с ИИ листове и видео на охлюва, изрязани от авторите | [попълнете: инструмент]; GPL v3                      |
| `apps/studio/src/wizard/templates/art` (15)  | нарисувани с AI Horde за петте шаблона                          | CreativeML OpenRAIL-M (изход на модела)              |
| иконите на блоковете „features“              | Lucide                                                          | ISC                                                  |
| `docs/readme`, `docs/accuracy`               | снимки на екрана и графики на самото приложение                 | GPL v3                                               |
| `apps/studio/public/icons`                   | от логото на проекта                                            | GPL v3                                               |

Картините, които охлювът рисува за потребителите, се правят с AI Horde в момента и
принадлежат на сайта на потребителя.

Използването на средства с ИИ за кода, документацията и картините е описано подробно в
[../AI/README.md](../AI/README.md) (Приложение 5 на регламента).
