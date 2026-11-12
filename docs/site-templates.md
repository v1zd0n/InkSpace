# Starter website templates

The five templates in `apps/studio/src/wizard/templates` are editable pages built
from the existing block registry. They are used when creating a site through
**Нов сайт**. The landing-page gallery draws its previews from the same block trees.

| Template       | Suggested theme | Composition                                                                              | Sections                                        |
| -------------- | --------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Blog           | Elegant         | An editorial opening, a journal note, three article introductions and an author story    | Начало, Статии, За мен, Контакти                |
| Portfolio      | Night           | A dark introduction, selected project cards, a three-step approach and a project enquiry | Начало, Проекти, Умения, Контакти               |
| Small business | Classic         | A personal introduction, service cards, working principles, hours and an enquiry form    | Начало, Услуги, За нас, Работно време, Контакти |
| Organisation   | Nature          | A community introduction, mission statement, activity cards and ways to contribute       | Начало, Мисия, Дейности, Включете се, Контакти  |
| Event          | Bold            | A dark opening, a three-part programme, location information and an organiser contact    | Начало, Програма, Място, Контакти               |

Colours, fonts and spacing use theme tokens. Text, cards, icons, sections and forms
remain normal editor blocks. The wizard's name, description, optional photo, theme
and section choices are applied by `buildBlocks`; changes go through schema
operations when the new site is created. An optional photo sits beside meaningful
introductory content, so omitting it leaves a complete opening.

Optional sections retain their existing ids and anchors. Omitting one removes its
menu entry and every call to action targeting it. A site without a contact form
does not keep contact buttons. Sample project names and business hours are starter
content to personalise; event dates and addresses are left explicitly unconfirmed.

The gallery supports the same cards, features, column spans, dividers and section
tones. Its shapes remain decorative and the template names and sections are given
as readable text.

Checks cover schema validity, heading structure, personalised answers and every
combination of optional sections. `e2e/site-templates.spec.ts` renders the actual
website documents with self-hosted fonts, scans accessibility, checks 768 px,
390 px and 320 px reflow, follows the contact link and fills the email field. Screenshots go
to the ignored `.local` folder.
