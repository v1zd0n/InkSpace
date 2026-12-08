# Тестване

InkSpace има около 2 400 автоматични теста в 20 пакета, 48 файла с браузърни тестове и 39
теста на Python. Всички се пускат при всеки pull request и всяка промяна в `main`. Числата по
пакети, примерите за това какво се проверява и точността на разпознаването са в
[competition/test-evidence.md](competition/test-evidence.md).

## Видове тестове

| Вид                            | С какво                               | Къде                                              |
| ------------------------------ | ------------------------------------- | ------------------------------------------------- |
| unit                           | Vitest                                | `*.test.ts` до кода във всеки пакет               |
| компоненти                     | Vitest + Testing Library + jsdom      | `apps/studio/src/**/*.test.tsx`                   |
| свойства (property-based)      | fast-check                            | `packages/schema/src/operations.property.test.ts` |
| интеграционни                  | Vitest срещу истински PostgreSQL      | `services/api/src/**/*.test.ts`                   |
| браузърни и достъпност         | Playwright + axe-core (WCAG 2.2 AA)   | `apps/studio/e2e/`                                |
| Python                         | pytest                                | `services/vision/tests/`                          |
| Docker образ                   | `docker build` + заявка към `/health` | CI, job „Vision“                                  |
| точност на разпознаването      | `pnpm --filter @ssb/sketch evaluate`  | всяка нощ, `docs/accuracy/`                       |
| лицензи                        | `scripts/check-licences.mjs`          | CI                                                |
| тайни в кода                   | gitleaks                              | CI                                                |
| ръчна проверка с екранни четци | NVDA, VoiceOver, TalkBack             | [a11y-test-protocol.md](a11y-test-protocol.md)    |
| с хора                         | пет задачи, SUS                       | [user-testing](user-testing)                      |

## Как се пускат

```sh
pnpm turbo lint typecheck test build      # всичко, както в CI (API-то иска docker compose up -d db)
pnpm --filter @ssb/studio test            # един пакет
pnpm --filter @ssb/studio e2e             # браузърните тестове
cd services/vision && python -m pytest    # услугата vision
pnpm --filter @ssb/sketch evaluate        # точността на разпознаването
```

## Правила

- Всяка нова функция идва с тест (CLAUDE.md, правилата на проекта).
- Тестовете, които викат истински езиков модел, са изключени по подразбиране и се пускат с
  `DRAWING_LIVE_TEST=1` или `DRAWING_CHAT_LIVE_TEST=1`. Всички останали работят без интернет.
- Външните услуги (Netlify, Vercel, GitHub, DNS, Groq, Supabase) се заменят в тестовете с
  подставени отговори по документацията им, затова тестовете не искат профили или ключове.

## Доказателства

- Зелен CI в GitHub Actions: https://github.com/v1zd0n/InkSpace/actions/workflows/ci.yml
- Историята на точността: клонът `accuracy-history` и `docs/accuracy/accuracy.svg`.
- Резултатите от тестването с хора: [user-testing/results.md](user-testing/results.md).
