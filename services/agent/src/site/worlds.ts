/**
 * How the snail finds the idea of a site, as a designer does before choosing a colour: what is
 * the one world this site lives in? A datathon becomes a casino of odds and chips, a hackathon on
 * a hill becomes the hill at sunset, an app about loneliness becomes a lantern left on. The world
 * gives the opening painting, its character, the objects the content is written on and the
 * words. It is found in the name, the place or what is offered – never a generic stock scene.
 */

export interface WorldExample {
  idea: string;
  world: string;
  character: string;
  objects: string;
}

/** Worked examples: the three references and our own. */
export const worldExamples: readonly WorldExample[] = [
  {
    idea: 'a university datathon',
    world: 'a casino of data: felt tables, slot machines, chandeliers – data science is about odds',
    character: 'a dealer bear in a bow tie',
    objects:
      'challenges on a spinning wheel, the schedule as a cash-out voucher, chips as section markers',
  },
  {
    idea: 'a hackathon named after a hill in Ottawa',
    world: 'the parliament tower on its hill at sunset, clouds, rolling hills in layers',
    character: 'none – the landmark is the hero',
    objects: 'numbers on painted signs, sponsors on snowbanks',
  },
  {
    idea: 'an app that helps students meet between classes',
    world: 'a snowy campus evening where a lantern left on means "come and sit with me"',
    character: 'a small paper lantern with a face',
    objects: 'chapters as hours of the evening, a cafeteria board, sticky notes on a cork board',
  },
  {
    idea: 'a family bakery',
    world: 'a cobbled street at dawn, warm light and flour in the shop window',
    character: 'the bakery cat on the window sill',
    objects: 'the menu on a chalkboard, opening hours on a door sign, bread in a basket',
  },
  {
    idea: 'a mountain hiking club',
    world: 'a trail at first light above the clouds',
    character: 'a mountain goat with a red scarf',
    objects: 'routes as trail signs, the calendar as tickets, a thermos and a map',
  },
  {
    idea: 'a school prom',
    world: 'a starry night over the school yard with paper moons and string lights',
    character: 'none',
    objects: 'the programme as tickets, a dress code as a stamp, photos as polaroids',
  },
  {
    idea: 'a barber shop',
    world: 'a 1950s barber saloon with a striped pole and leather chairs',
    character: 'a moustached walrus barber',
    objects: 'prices on a sign, appointments as tickets',
  },
  {
    idea: 'a wedding photographer',
    world: 'a darkroom where photographs dry on a line under a red light',
    character: 'none',
    objects: 'works as polaroids on clothespins, packages as stamps',
  },
  {
    idea: 'a coding course for children',
    world: 'a robot workshop full of gears and paper rockets',
    character: 'a small friendly robot with a screwdriver',
    objects: 'lessons as tickets to launch, parents’ questions as notes',
  },
  {
    idea: 'a yoga studio by a lake',
    world: 'sunrise over a quiet lake, mats on a wooden deck, mist',
    character: 'a heron standing on one leg',
    objects: 'the timetable on paper, prices as notes',
  },
  {
    idea: 'a car repair shop',
    world: 'a 1960s garage with a vintage car on the lift and tools on a pegboard',
    character: 'a raccoon mechanic with a wrench',
    objects: 'services as tickets from the service desk, hours on a metal sign',
  },
  {
    idea: 'a florist',
    world: 'a greenhouse in spring, buckets of tulips, light through the glass',
    character: 'a bumblebee',
    objects: 'bouquets as polaroids, delivery areas on a map card',
  },
  {
    idea: 'a local library',
    world: 'a cosy reading nook on a rainy evening, lamp light on the shelves',
    character: 'a cat asleep on a stack of books',
    objects: 'events as notes on a board, opening hours as a stamp in a book',
  },
  {
    idea: 'a honey farm',
    world: 'beehives on a meadow in late summer, golden light, lavender rows',
    character: 'a bee with a straw hat',
    objects: 'jars as stamps with prices, the farm story on kraft paper',
  },
];

/** The examples as a few lines for the model. */
export function worldLines(): string {
  return worldExamples
    .map(
      (example) =>
        `- ${example.idea} → ${example.world}; character: ${example.character}; objects: ${example.objects}`,
    )
    .join('\n');
}

/** What a designer asks before deciding the world (part of the instructions to the model). */
export const designerQuestions = [
  'Who is it for, and what should they feel in the first second?',
  'What metaphor hides in the name, the place or the thing offered?',
  'What single picture would make someone take a screenshot?',
  'Which objects of that world can carry the content (tickets, signs, notes, polaroids)?',
  'What is the one signature moment of the site (the plaque, a band, the character peeking)?',
];
