# Рисунките на сайтовете: стилове и промптове

Сайтовете, които прави охлювът, и петте готови сайта (темплейтите) имат свои рисунки:

- **сцена в началото** – рисуван пейзаж на цял екран, като Hack the Hill и Porchlight;
- **изрязани герои и предмети** – талисман и предмети от света на сайта, като мечето на TAMU Datathon.

Рисунките се правят **в проекта**, с AI Horde – безплатната доброволна мрежа, която охлювът вече ползва. Тук са стиловете и всички промптове.

## Как се правят

```
pnpm --filter @ssb/agent art <manifest.json> [--dry-run] [--only id,id] [--parallel 4]
pnpm --filter @ssb/agent art <manifest.json> --pick id=2
```

- **`--dry-run`** показва цената в kudos, без да рисува.
- **Без `--pick`.** Скриптът (`services/agent/src/art/cli.ts`) прави по 2–4 кандидата на картина:
  - всички отиват в `.local/art/<манифест>/<id>/` (`1.png`, `2.png`…);
  - `sheet.png` ги показва един до друг с номерата им.
- **`--pick`** запазва избрания кандидат като WebP:
  - **сцена:** 1920 px, уголемена с Lanczos и леко изострена;
  - **изрязан предмет:** до 720 px, с прозрачен фон.
- **Номерът на всяка изпратена заявка се пази** (`job.json`). Ако скриптът спре, при повторно пускане той продължава същата заявка, вместо да праща нова.
- **Ключът** е `HORDE_API_KEY` от `.env` и никъде не се показва.

**Модел.** Сцените и изрязаните предмети се рисуват с FLUX.1 [schnell]:

- 6 стъпки, cfg 1, `k_euler` + `karras`, по справочника на моделите на AI Horde;
- той следва най-точно дълго описание.

**Изрязване на фона.** Предметите се рисуват на бял фон, а фонът се маха локално с U-2-NetP.

**Kudos.** Акаунтът има малко kudos, затова:

- **размер:** картините се рисуват до 1 мегапиксел;
- **уголемяване:** на сървъра е само по желание (`"upscale": true`, иска kudos);
- **изчакване:** заявките чакат на безплатната опашка (обикновено 15–25 минути).

## Осемте стила (`services/agent/src/art/kits.ts`)

**Цел.** Всеки стил назовава истински начин на рисуване, за да изглежда рисунката направена на ръка: една техника, една светлина, ограничени цветове и никакъв текст. Един сайт ползва един стил за всичките си рисунки.

**Структура.** Всеки промпт започва с описанието на стила и продължава с това, което има на картината, цветовете на сайта и, за сцена, къде ще стоят думите.

**Отрицания.** В промпта няма „без…“, защото моделът рисува всяко съществително, което прочете. Нежеланото е в негативния промпт, а не в положителния.

| Стил             | Описание на сцена (начало на промпта)                                                                                                                                                                                                                                   | За какво                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Гваш             | A gouache painting in the style of a modern storybook: opaque matte paint with visible dry-brush strokes, soft painterly edges, simplified shapes, gentle warm light, muted harmonious colours, fine paper grain.                                                       | кафенета, пекарни, занаяти, деца, книги      |
| Пейзаж на слоеве | A flat painted landscape illustration built from layered silhouettes, with atmospheric depth from a warm foreground to a hazy background, soft clouds with dry-brush edges, simplified buildings, a smooth gradient sky, gouache texture and golden-hour light.         | градове, училища, събития, туризъм, общности |
| Анимационен      | A hand-drawn cartoon illustration with bold clean dark-brown outlines of even weight, flat cel shading with one soft shadow tone, warm saturated but harmonious colours, rounded friendly shapes and subtle paper grain, like the background art of an animated series. | панаири, фестивали, игри, деца, хакатони     |
| Туш и акварел    | A loose ink-and-watercolour illustration: confident fine pen lines, transparent watercolour washes that bleed softly, white paper showing through, a restrained palette and the feel of an editorial sketchbook.                                                        | архитекти, писатели, ателиета, пътувания     |
| Плосък със зърно | A flat vector-style illustration with a soft grain texture, simple geometric shapes, a limited palette of four colours, subtle gradients and a clean modern editorial composition.                                                                                      | технологии, услуги, портфолиа                |
| Изрязана хартия  | A layered paper-cut illustration made of matte coloured craft paper, each layer casting a soft shadow on the one behind it, handmade imperfect edges, gentle depth and the feeling of a diorama.                                                                        | организации, природа, образование            |
| Ризограф         | A risograph print illustration in three spot colours with visible halftone grain, slight misregistration between the colour layers, bold simple shapes and overprinted colours mixing where they meet, in a zine aesthetic.                                             | младежи, музика, изкуство, смели събития     |
| Линогравюра      | A linocut print with bold carved lines and visible gouge marks, high contrast, textured ink with uneven coverage, two colours on cream paper and a folk-art simplicity.                                                                                                 | занаяти, храна, ферми, фолклор               |

**Как продължава промптът.** След описанието на стила следват:

- **сюжетът на картината;**
- **цветовете:** „Colour palette: …“;
- **за сцена:**
  - „A wide establishing view with depth, seen from eye level or a little above.“;
  - и къде е спокойната част за думите, например „The left third of the picture is calm and open, with little detail, leaving room for words.“;
- **за изрязан предмет:**
  - описанието на стила без място (без небе, хълмове или под);
  - и „One single object alone, the whole of it visible with clear space around it, centred on a plain flat white background.“

**Негативен промпт** (за моделите, които го четат):

> photo, photorealistic, 3d render, cgi, glossy plastic, airbrushed, text, letters, words, typography, watermark, signature, logo, frame, border, blurry, lowres, jpeg artifacts, deformed, bad anatomy, extra limbs, extra fingers, distorted face, oversaturated, neon glow, collage, multiple panels

**Какво показа изпитването** (`services/agent/src/art/style-tests.json`):

- **Качество:** сцените с FLUX в гваш и в пейзаж на слоеве са на нивото на наградените сайтове.
- **Надписи:** табели и витрини водят до надписи („BAKERY“) или подпис в ъгъла. Затова сюжетите избягват думите „sign“, „poster“, „menu board“ и т.н., а проверката със зрение отхвърля всяка картина с букви.
- **Изрязани предмети:** излизат чисти само с описание без място. Иначе моделът рисува цяла сцена.

## Петте готови сайта (`apps/studio/src/wizard/templates/art/manifest.json`)

Всеки темплейт има свой свят: сцена в началото и два изрязани предмета или героя. Картините се избират на ръка от кандидатите.

### Събитие – „Нощен панаир“ (анимационен)

**`event-scene`** (сцена, думите в средата):

> A night fair on a small old-town square, seen from slightly above: a red-and-cream striped circus tent on the right, wooden market stalls with striped awnings on the left, warm festoon lights zigzagging overhead between the houses, paper lanterns, a deep navy night sky with a few stars, a golden glow on the cobblestones, the middle of the square open and empty. Colour palette: deep navy, coral red, warm gold and cream.

**`event-owl`** (герой):

> A friendly barn owl usher standing upright, wearing a small red usher cap with a gold band, holding a blank paper admission ticket in one wing, big kind eyes.

**`event-tickets`** (предмет):

> A small stack of blank cream paper tickets tied with a red ribbon.

### Бизнес – „Улицата сутрин“ (гваш)

**`business-scene`** (сцена, думите вляво):

> A quiet cobbled street in an old town on a sunny morning: on the right a small shop with a striped awning and a big bright window full of bread and flowers, potted plants and a bench by the door, a bicycle with a basket leaning on the wall, warm sunlight and soft shadows; on the left the street opens into calm light. Colour palette: cream, terracotta, sage green and warm gold.

**`business-cat`** (герой):

> A ginger cat sitting upright, content, its tail curled around its paws.

**`business-basket`** (предмет):

> A wicker basket holding a parcel wrapped in kraft paper and tied with string, a bunch of fresh flowers and a round loaf of bread.

### Организация – „Общата градина“ (пейзаж на слоеве)

**`organisation-scene`** (сцена, думите в средата):

> A community garden on gentle rolling hills at golden hour: raised vegetable beds in rows, a small glass greenhouse, sunflowers along a wooden fence, a path leading up to an old oak on the hilltop, a few birds in a peach sky, the sky in the middle wide and calm. Colour palette: leaf green, sun yellow, clay red and peach.

**`organisation-hedgehog`** (герой):

> A small hedgehog gardener standing on its hind legs and holding a green watering can, with a friendly face.

**`organisation-basket`** (предмет):

> A woven basket full of fresh vegetables: carrots with green tops, red tomatoes and a head of lettuce, with a small garden trowel leaning on it.

### Блог – „Нощната читалня“ (гваш)

**`blog-scene`** (сцена, думите вляво):

> A cosy reading nook at night: a deep armchair beside a tall window with raindrops on the glass and soft blurred city lights outside, a warm floor lamp casting a pool of golden light, shelves full of books, a steaming cup on a small side table; the left side of the room in calm soft shadow. Colour palette: ink blue, lamp amber, wine red and warm paper.

**`blog-cat`** (герой):

> A grey tabby cat curled up asleep on a small stack of old books.

**`blog-notebook`** (предмет):

> An open notebook with blank cream pages, a fountain pen lying across it and a pressed flower.

### Портфолио – „Ателието на покрива“ (плосък със зърно)

**`portfolio-scene`** (сцена, думите вдясно):

> An artist's rooftop studio at dusk: a huge window looking over old city roofs and a violet evening sky, an easel with a canvas of bold colour shapes, a long work table with brushes in jars, plants and a warm desk lamp; the right side of the room calm and dim. Colour palette: violet dusk, amber lamp light, teal and soft coral.

**`portfolio-easel`** (предмет):

> A wooden easel holding a small canvas painted with bold abstract colour shapes, with a jar of brushes at its foot.

**`portfolio-palette`** (предмет):

> A round wooden artist's palette with thick dabs of teal, coral, amber and violet paint, two brushes lying across it.

Първата идея беше фотоапарат върху скицник, но моделът написа на фотоапарата измислена марка. Предметите, които в живота имат надписи (фотоапарати, книги с корици, опаковки), почти винаги излизат с букви, затова са сменени с предмети без надписи.

## Рисунките на сайт от охлюва

Охлювът пише сюжетите сам, на английски, в стъпката „идея“ (`services/agent/src/site/maker.ts`): сцената на света, героя и до два предмета. Те минават през същите стилове.

Всяка картина (`services/agent/src/site/paintSlot.ts`):

1. **Кандидати:** рисува се в 2 кандидата.
2. **Проверка със зрение:** `qwen/qwen3.8-27b` в Groq отхвърля:
   - букви, думи, числа или воден знак;
   - счупено или излишно тяло, разтопено лице;
   - колаж, снимка вместо рисунка;
   - друг сюжет.
3. **Изрязване:** изрязаният герой получава прозрачен фон.
4. **Запазване:** WebP с размера, в който се показва.
5. **Скица:** от готовата картина се вадят линиите на скицата (`services/agent/src/art/lineArt.ts`).

В редактора охлювът първо скицира тези линии върху мястото на картината и после я оцветява. Картината е проверена преди това: рисуването само показва как се прави.

Ако никой кандидат не мине проверката, мястото остава празно и охлювът казва това. Лоша рисунка не се показва.
