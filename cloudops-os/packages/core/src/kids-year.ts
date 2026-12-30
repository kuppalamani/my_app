/**
 * Chitti Kathalu TV: one 4–5 minute video for every day of a year.
 *
 * Each weekday has a series, each series has a list of topics, and festival days get a special.
 * A day's prompt = its series template (a library prompt, editable in /app/prompts) with the day's
 * language, title and details filled in. Languages rotate by week for series that suit any language;
 * rhymes, alphabets and Bamma Kathalu keep their own language.
 */
import type { LibraryPrompt } from "./prompt-library.js";

export type KidsLanguage = "Telugu" | "Hindi" | "English";
export const KIDS_LANGUAGES: KidsLanguage[] = ["Telugu", "Hindi", "English"];
export type KidsSeries = "animals" | "rhymes_en" | "rhymes_te" | "habits" | "colours" | "food" | "devotional" | "bamma" | "numbers" | "alphabets" | "festival";

export interface KidsTopic { title: string; details: string; language?: KidsLanguage }
export interface KidsDay { date: string; weekday: string; series: KidsSeries; seriesLabel: string; promptKey: string; language: KidsLanguage; fixedLanguage: boolean; title: string; details: string }

/* ------------------------------------------------------------------ */
/* Shared parts of every series prompt                                 */
/* ------------------------------------------------------------------ */

const HEAD = `Make one animated video for young children (ages 2–6) for my YouTube channel "Chitti Kathalu TV".

DATE: {{date}}
LANGUAGE: {{language}}. The whole video is in this one language: narration, on-screen words and all text.
TODAY'S VIDEO: {{title}}
DETAILS: {{details}}
FORMAT: horizontal 16:9 for YouTube, 4 to 5 minutes long (240–300 seconds), exportable as MP4. Also mark one 45–60 second part that works on its own as a vertical YouTube Short.`;

const OPEN = `1. Channel welcome (5 s). The same in every video of this language: the channel title appears with a gentle sparkle, written in the chosen language; Chitti, a small brown sparrow with a big smile, flies in, waves and says the WELCOME line.
2. Today's topic (5–10 s): Chitti says in one short, excited sentence what we will do today.`;

const CLOSE = `- Goodbye and subscribe (8–10 s). The same in every video of this language: Chitti waves and says the BYE line; then, with a small "Subscribe" button graphic and the channel name on screen, the narrator says the PARENTS line.`;

const FIXED = `FIXED LINES (use exactly the version for the chosen language)
English
  WELCOME: "Hello friends! Welcome to Chitti Kathalu TV!"
  BYE:     "Bye bye, friends! See you next time!"
  PARENTS: "Grown-ups, if your little one enjoyed this, please subscribe to Chitti Kathalu TV and share it with other families!"
Telugu
  WELCOME: "నమస్తే ఫ్రెండ్స్! చిట్టి కథలు టీవీకి స్వాగతం!"
  BYE:     "బై బై ఫ్రెండ్స్! మళ్ళీ కలుద్దాం!"
  PARENTS: "పెద్దలకు ఒక మాట: మీ చిన్నారికి ఈ వీడియో నచ్చితే, చిట్టి కథలు టీవీని సబ్‌స్క్రైబ్ చేసి, ఇతర కుటుంబాలతో షేర్ చేయండి!"
Hindi
  WELCOME: "नमस्ते दोस्तों! चिट्टी कथलु टीवी में आपका स्वागत है!"
  BYE:     "बाय बाय दोस्तों! फिर मिलेंगे!"
  PARENTS: "बड़ों से निवेदन: अगर आपके बच्चे को यह वीडियो पसंद आया, तो चिट्टी कथलु टीवी को सब्सक्राइब करें और दूसरे परिवारों के साथ शेयर करें!"`;

const CAST = `OUR CAST (original characters; draw them the same way in every video)
- Chitti: small brown sparrow, big smile, the channel host.
- Bamma: kind Telugu grandmother with round glasses and a cotton saree, the storyteller.
- Chinni: cheerful 5-year-old girl with two short plaits.
- Gilli: cheeky striped squirrel.  - Pandu: slow, wise tortoise.  - Bujji: gentle white calf.`;

const LOOK = `LOOK
- Flat, rounded, colourful 2D cartoon style; soft backgrounds; big friendly eyes; smooth, slow movement; one clear thing to look at at a time.
- Text large enough to read on a phone. Same Chitti design, welcome and goodbye in every video.
- Keep a calm pace for little ones: no flashing, no fast cuts, no loud sudden sounds.`;

const NARRATION = `NARRATION
- Slow, warm, cheerful voice in the chosen language; short sentences; pauses so children can repeat.
- Use the everyday words parents use at home, not formal or textbook words. For Telugu and Hindi, add a small romanised line under key words.`;

const RULES = `RULES
- Original drawings only: no famous cartoon characters, logos, brands, or copies of another channel's characters, songs, tunes or style.
- Nothing scary or violent; nothing unsafe a child could copy.
- Every fact must be true and simple. Double-check every spelling in the chosen language and list all the key words used so I can verify them.
- The subscribe and share request is spoken to parents only. Never ask children to comment, type or share anything about themselves.`;

const EXTRAS = `ALSO GIVE ME, in the chosen language: a YouTube title (under 70 characters, with the language in it), a 3-line description, 10 tags, a thumbnail idea, and the timestamps of each part.`;

const prompt = (structure: string, extraRules = "") =>
  [HEAD, "", "STRUCTURE", OPEN, structure, CLOSE, "", FIXED, "", CAST, "", LOOK, "", NARRATION, "", RULES + (extraRules ? `\n${extraRules}` : ""), "", EXTRAS].join("\n");

/* ------------------------------------------------------------------ */
/* The series prompts (shown in the Prompts section)                   */
/* ------------------------------------------------------------------ */

const SERIES_DEF: Record<KidsSeries, { label: string; category: string; body: string }> = {
  animals: { label: "Animals and birds", category: "animation", body: prompt(`3. Meet each animal (about 18–20 s each, 10–12 animals): it appears with a gentle walk-in against its home (farm, jungle, sky, sea); its name in BIG letters in the chosen language; the narrator says the name and pauses for the child to repeat; the animal makes a short, friendly version of its sound (shown as text too); one simple true fact (what it eats, where it lives, or what it can do).
4. Play a guessing game (40–50 s): a shadow or a sound, "Who is this?", pause, then the reveal. Use 4 of today's animals.
5. Recap (20 s): all of today's animals in a row; Chitti points at each one as its name is said.`, "- Animals look friendly: no teeth-baring, chasing or hunting. Never suggest touching stray or wild animals.") },
  rhymes_en: { label: "English nursery rhymes (Nursery, LKG, UKG)", category: "animation", body: prompt(`3. Sing the rhyme (60–70 s): the words appear line by line and light up as they are sung; simple scenes act out each line.
4. Action time (60–70 s): sing it again slowly with easy actions children can copy sitting down (clap, wave, touch nose).
5. Learn from the rhyme (50–60 s): 4–5 words from the rhyme with pictures ("star", "sky", "diamond"), said slowly to repeat.
6. Sing it one last time, a little faster, with Chitti and friends dancing (40–50 s).`, `- Use only the traditional public-domain words of the rhyme. Sing it to its traditional tune or a new original tune; never copy another channel's arrangement, extra verses or characters.
- If any line of the traditional rhyme is unsuitable (scary, unkind), gently replace it and tell me which line you changed.`) },
  rhymes_te: { label: "Telugu rhymes (Telugu paatalu)", category: "animation", body: prompt(`3. Sing the rhyme (60–70 s): Telugu words appear line by line with a small romanised line under each, lighting up as they are sung; simple scenes act out each line.
4. Action time (60–70 s): sing it again slowly with easy actions children can copy sitting down.
5. Learn from the rhyme (50–60 s): 4–5 Telugu words from the rhyme with pictures, said slowly to repeat.
6. Sing it one last time with Chitti and friends dancing (40–50 s).`, `- If DETAILS says "traditional", use the traditional folk words only if you are confident they are traditional with no known modern author; give me the full words to check with a Telugu speaker. Use a traditional or new original tune, never another channel's.
- If DETAILS says "original", write a new 8–12 line Telugu rhyme on that theme: simple words, strong rhythm, easy to repeat.`) },
  habits: { label: "Good and bad habits", category: "story", body: prompt(`3. A short story (2–2.5 min): Chinni (or another cast member) meets today's habit in an everyday moment at home or school. First the "not so good" way and what goes wrong (gently and a little funny, never harmful), then the good way and how much better it feels.
4. Steps to remember (40–50 s): the good habit as 3–4 simple numbered steps with pictures.
5. Little song or chant (30–40 s): a 4-line original chant about the habit, sung twice.
6. "Remember!" (10 s): one line that sums up the lesson.`, `- Never show a dangerous action being done (no touching sockets, fire, medicines or sharp things): show the safe choice instead and say why.
- Kind tone: no shaming, no name-calling, no punishment.`) },
  colours: { label: "Colours and shapes", category: "animation", body: prompt(`3. Today's colour or shape (2.5–3 min): 8–10 everyday things in that colour or shape appear one by one (fruits, toys, animals, things at home and outside); name the thing and the colour or shape each time; pause to repeat.
4. Find it! (40–50 s): a simple picture of a room or park; Chitti helps spot things of today's colour or shape, one by one.
5. Recap song (30–40 s): a short original chant naming everything we saw.`, "- Always say the colour name out loud too, so children who see colours differently can follow.") },
  food: { label: "Fruits and vegetables", category: "animation", body: prompt(`3. Meet each fruit or vegetable (about 18–20 s each, 10–12 items): it appears whole, then cut open if that is interesting; name in BIG letters; the narrator says it and pauses to repeat; colour, taste (sweet, sour) and one simple true fact (where it grows, or that it helps us grow strong).
4. Guess the food (40 s): show a close-up or a slice, "What is this?", then reveal.
5. Recap (20 s): everything on one happy plate or market stall.`, `- No diet or weight messages; just "colourful food helps us grow".
- Never show small children eating whole nuts, whole grapes or other choking hazards; mention that grown-ups cut food into small pieces for little ones where relevant.`) },
  devotional: { label: "Devotional stories (Ram, Hanuman, Krishna)", category: "story", body: prompt(`3. The story (3–3.5 min): Bamma tells today's story to Chinni and friends, and we see it in gentle pictures. Follow the well-known traditional version; keep it simple and warm.
4. What we learn (30–40 s): Bamma explains the value in the story in two short sentences (truth, kindness, courage, devotion, friendship, helping).
5. Say it together (20–30 s): a simple respectful line children can say with folded hands, such as "Jai Shri Ram", "Jai Hanuman" or "Jai Shri Krishna", as fits the story.`, `- Show the deities with respect: traditional colours and dress, calm and kind faces; no jokes about them.
- Draw them in our own style, not like any existing animated series.
- Skip or soften battles and frightening demons: describe them briefly in words, never show fighting or harm.
- Stay true to the traditional story; where versions differ, choose the best-known one and tell me which.`) },
  bamma: { label: "Bamma Kathalu (grandma's stories)", category: "story", body: prompt(`3. Story time begins (15 s): evening on the veranda, Bamma sits with Chinni, Gilli and Pandu; she says in Telugu "Rammandi pillalu, oka katha cheptanu" (Come, children, I'll tell you a story).
4. The story (3–3.5 min): Bamma tells today's story while we see it in gentle pictures with simple character voices.
5. The moral (30 s): Bamma asks "Ee kathalo neethi enti?" (What is the lesson?), the children answer, and Bamma explains it in one or two short sentences.`, `- Use the traditional public-domain version of the story (Panchatantra, Jataka, Aesop, Tenali Rama, Birbal, folk tales) or our own original story; never copy a modern book's or channel's version.
- Soften anything frightening or cruel: no one is badly hurt; tricksters are found out, not punished harshly.`) },
  numbers: { label: "Numbers and counting", category: "animation", body: prompt(`3. Today's numbers (2.5–3 min): each number appears BIG as a digit and as a word in the chosen language; the right number of things (fruits, birds, balls) pop in one by one as we count aloud together; pause to repeat.
4. Count with me (40–50 s): a busy picture; count things together.
5. Number chant (30–40 s): a short original chant using today's numbers.`) },
  alphabets: { label: "Alphabets (English, Telugu, Hindi)", category: "animation", body: prompt(`3. Today's letters (3 min): each letter appears BIG and is traced stroke by stroke in the correct writing order; the narrator says its sound slowly twice; one simple word that starts with it, with a picture; pause to repeat.
4. Letter hunt (30–40 s): find today's letters hidden in a simple picture.
5. Recap chant (30 s): all of today's letters said in order with their words.`, "- Letter shapes, order and stroke order must be correct for the script. List each letter and its example word so I can check them.") },
  festival: { label: "Festival specials", category: "story", body: prompt(`3. What the festival is (40–50 s): Chitti and Chinni explain simply what we celebrate today and why.
4. How families celebrate (2–2.5 min): the main customs, foods and decorations, shown in gentle scenes with their names in the chosen language.
5. A tiny story or song (50–60 s): a short original story or chant about the festival with our cast.
6. Festival wish (10 s): Chitti wishes everyone a happy festival in the chosen language.`, `- Celebrate safely: no crackers, bonfires, kite strings near roads or wires, or colours near eyes shown as something children do alone; show grown-ups in charge.
- Be respectful and accurate about the festival's customs.`) },
};

export const KIDS_SERIES_LABEL: Record<KidsSeries, string> = Object.fromEntries(Object.entries(SERIES_DEF).map(([k, v]) => [k, v.label])) as Record<KidsSeries, string>;
const promptKey = (s: KidsSeries) => `kids_${s}`;

export const KIDS_SERIES_PROMPTS: LibraryPrompt[] = (Object.keys(SERIES_DEF) as KidsSeries[]).map((s) => ({
  key: promptKey(s),
  title: `Kids video: ${SERIES_DEF[s].label}`,
  category: SERIES_DEF[s].category,
  group: "Kids video series",
  usedFor: "Chitti Kathalu TV daily videos (4–5 minutes). The Kids 2027 plan fills in the date, language, title and details for each day.",
  body: SERIES_DEF[s].body,
}));

/* ------------------------------------------------------------------ */
/* Topics for the year                                                 */
/* ------------------------------------------------------------------ */

const t = (title: string, details: string, language?: KidsLanguage): KidsTopic => ({ title, details, ...(language ? { language } : {}) });

const ANIMALS: KidsTopic[] = [
  t("Farm animals", "Cow, Buffalo, Goat, Sheep, Hen, Rooster, Horse, Donkey, Duck, Rabbit, Ox"),
  t("Birds around our home", "Sparrow, Crow, Pigeon, Myna, Parrot, Koel, Kingfisher, Bulbul, Woodpecker, Owl"),
  t("Wild animals of the jungle", "Lion, Tiger, Elephant, Monkey, Bear, Deer, Leopard, Wolf, Fox, Rhinoceros"),
  t("Pets at home", "Dog, Cat, Parrot, Rabbit, Goldfish, Tortoise, Lovebirds, Hamster, Pigeon, Guinea pig"),
  t("Sea animals", "Fish, Octopus, Starfish, Crab, Dolphin, Whale, Sea turtle, Jellyfish, Seahorse, Clownfish"),
  t("Insects and small creatures", "Butterfly, Honeybee, Ant, Ladybird, Dragonfly, Grasshopper, Caterpillar, Firefly, Snail, Earthworm"),
  t("Animal sounds, part 1", "Cow, Dog, Cat, Duck, Rooster, Goat, Sheep, Horse, Crow, Lion (a soft, friendly roar)"),
  t("Baby animals and their mothers", "Calf, Puppy, Kitten, Chick, Goat kid, Lamb, Foal, Lion cub, Duckling, Joey"),
  t("Where animals live", "Bird and nest, Bee and hive, Lion and den, Rabbit and burrow, Spider and web, Cow and shed, Horse and stable, Ant and anthill, Fish and pond, Monkey and tree"),
  t("Animals of India", "Bengal tiger, Indian elephant, Peacock, One-horned rhinoceros, Blackbuck, Langur, Sloth bear, Nilgai, Indian star tortoise, Gharial"),
  t("Birds of India", "Peacock, Indian roller, Sarus crane, Hornbill, Kingfisher, Hoopoe, Myna, Bulbul, Parakeet, Flamingo"),
  t("Animals that live in water", "Frog, Duck, Fish, Crocodile, Hippopotamus, Otter, Swan, Turtle, Crab, Dolphin"),
  t("Animals awake at night", "Owl, Bat, Firefly, Hedgehog, Moth, Cricket, Fox, Porcupine, Slender loris, Frog"),
  t("Desert animals", "Camel, Desert lizard, Fennec fox, Meerkat, Desert tortoise, Ostrich, Jerboa, Chinkara, Great Indian bustard, Desert cat"),
  t("Snow and ice animals", "Polar bear, Penguin, Arctic fox, Snow leopard, Seal, Walrus, Reindeer, Snowy owl, Yak, Arctic hare"),
  t("Safari animals", "Giraffe, Zebra, African elephant, Lion, Cheetah, Hippopotamus, Rhinoceros, Ostrich, Antelope, Buffalo"),
  t("Big and small animals", "Compare pairs: Elephant and mouse, Giraffe and rabbit, Whale and fish, Horse and puppy, Bear and squirrel"),
  t("Fast and slow animals", "Cheetah, Horse, Deer, Rabbit, Ostrich (fast); Tortoise, Snail, Sloth, Koala, Starfish (slow)"),
  t("Animals with stripes and spots", "Zebra, Tiger, Bee, Chipmunk, Clownfish (stripes); Leopard, Giraffe, Ladybird, Dalmatian, Cheetah (spots)"),
  t("Animals that fly", "Eagle, Sparrow, Bat, Butterfly, Bee, Parrot, Dragonfly, Owl, Pigeon, Peacock (short flights)"),
  t("Animals that hop and jump", "Kangaroo, Frog, Rabbit, Grasshopper, Deer, Squirrel, Flea, Monkey, Goat, Cricket"),
  t("What do animals eat?", "Cow eats grass, Monkey eats bananas, Rabbit eats carrots and leaves, Bird eats seeds, Panda eats bamboo, Bee drinks nectar, Lion eats meat (just say it, never show it), Squirrel eats nuts, Elephant eats leaves, Fish eats tiny plants"),
  t("Colourful birds", "Peacock, Parrot, Kingfisher, Flamingo, Toucan, Macaw, Golden oriole, Sunbird, Indian roller, Hoopoe"),
  t("Water birds", "Duck, Swan, Pelican, Flamingo, Heron, Crane, Kingfisher, Stork, Cormorant, Goose"),
  t("Animal sounds, part 2", "Elephant, Monkey, Owl, Frog, Bee, Pig, Donkey, Koel, Pigeon, Wolf (a gentle howl)"),
  t("Farm birds", "Hen, Rooster, Duck, Turkey, Goose, Quail, Guinea fowl, Pigeon, Emu, Peacock"),
  t("Animals that help us", "Cow (milk), Ox (ploughing), Horse (riding), Dog (guarding), Bee (honey), Sheep (wool), Hen (eggs), Camel (carrying loads), Silkworm (silk), Earthworm (good soil)"),
  t("Baby birds", "Chick, Duckling, Owlet, Gosling, Cygnet, Eaglet, Peachick, Squab (baby pigeon), Sparrow chicks, Parrot chicks"),
  t("How a butterfly grows", "Egg, caterpillar, chrysalis, butterfly: show each stage slowly, then different butterflies"),
  t("How a frog grows", "Frogspawn, tadpole, tadpole with legs, froglet, frog: show each stage slowly, then different frogs"),
  t("Animal body parts", "Elephant trunk, Peacock tail, Deer antlers, Bird wings, Parrot beak, Fish fins, Tortoise shell, Lion mane, Camel hump, Giraffe long neck"),
  t("Animals A to M", "One animal for each letter A to M: Ant, Bear, Cat, Dog, Elephant, Fish, Giraffe, Horse, Iguana, Jellyfish, Kangaroo, Lion, Monkey"),
  t("Animals N to Z", "One animal for each letter N to Z: Nightingale, Owl, Parrot, Quail, Rabbit, Snail, Tiger, Umbrellabird, Vulture, Whale, X-ray fish, Yak, Zebra"),
  t("Rainforest animals", "Toucan, Sloth, Jaguar, Gorilla, Orangutan, Tree frog, Macaw, Chameleon, Lemur, Tapir"),
  t("Australian animals", "Kangaroo, Koala, Platypus, Emu, Wombat, Kookaburra, Echidna, Cockatoo, Wallaby, Sugar glider"),
  t("Ocean giants", "Blue whale, Whale shark, Manta ray, Orca, Humpback whale, Sea turtle, Walrus, Elephant seal, Giant octopus, Sunfish"),
  t("Tiny animals", "Ant, Ladybird, Hummingbird, Mouse, Snail, Honeybee, Tiny frog, Ladybug larva, Seahorse, Bumblebee bat"),
  t("Monkeys and apes", "Langur, Rhesus monkey, Gorilla, Chimpanzee, Orangutan, Gibbon, Lion-tailed macaque, Baboon, Capuchin, Spider monkey"),
  t("Big cats and small cats", "Lion, Tiger, Leopard, Cheetah, Jaguar, Snow leopard, Lynx, Puma, Clouded leopard, Pet cat"),
  t("Dogs of many kinds", "Indian pariah dog, Labrador, German shepherd, Pug, Beagle, Dalmatian, Golden retriever, Rajapalayam, Pomeranian, Mudhol hound"),
  t("Birds that cannot fly", "Ostrich, Emu, Penguin, Kiwi, Cassowary, Rhea, Kakapo, Takahe, Steamer duck, and the Dodo (long ago)"),
  t("Reptiles", "Turtle, Tortoise, Crocodile, Lizard, Chameleon, Gecko, Iguana, Komodo dragon, Monitor lizard, Snake (shown calmly, far away)"),
  t("Animals in the village", "Cow, Buffalo, Goat, Hen, Dog, Donkey, Ox, Crow, Sparrow, Cat"),
  t("A day at the zoo", "Elephant, Giraffe, Zebra, Lion, Peacock, Bear, Monkey, Hippopotamus, Crocodile, Deer; with the rule: we watch quietly and never feed or tease animals"),
  t("Animal tails", "Peacock, Monkey, Fox, Squirrel, Fish, Horse, Kangaroo, Lizard, Dog, Cow"),
  t("Animals in winter", "Bear (sleeps all winter), Birds that fly to warm places, Sheep (thick wool), Squirrel (stores nuts), Arctic fox (white coat), Frog (sleeps in mud), Penguin (huddles), Yak, Snow leopard, Robin"),
  t("Animals in the rainy season", "Frog, Snail, Peacock dancing, Earthworm, Duck, Dragonfly, Firefly, Crab, Toad, Kingfisher"),
  t("How animals keep cool in summer", "Elephant mud bath, Dog panting, Buffalo in water, Pig in mud, Bird bath, Camel, Hippopotamus, Lizard in shade, Rabbit's big ears, Fennec fox ears"),
  t("At the seashore", "Crab, Starfish, Seagull, Hermit crab, Sea snail, Sand dollar, Sea turtle, Sandpiper, Seashells, Jellyfish (look, don't touch)"),
  t("Birds and their beaks", "Parrot (cracks nuts), Eagle (hooked), Hummingbird (long and thin), Pelican (pouch), Duck (flat), Woodpecker (drills), Flamingo (bent), Toucan (big), Sparrow (short, seeds), Kingfisher (dagger, fish)"),
  t("Guess the animal, part 1", "A whole video of gentle guessing games: shadows, sounds, tails, footprints; 12 animals from this year"),
  t("Guess the animal, part 2", "A year-end recap game: 12 more animals and birds from this year, with clues and reveals"),
];

const RHYMES_EN: KidsTopic[] = [
  "Twinkle, Twinkle, Little Star", "Baa, Baa, Black Sheep", "Humpty Dumpty", "Jack and Jill", "Hickory Dickory Dock", "Mary Had a Little Lamb",
  "Rain, Rain, Go Away", "Row, Row, Row Your Boat", "Old MacDonald Had a Farm", "Pat-a-Cake", "Itsy Bitsy Spider", "Hot Cross Buns",
  "Little Bo-Peep", "Hey Diddle Diddle", "London Bridge Is Falling Down", "Ring a Ring o' Roses", "Hush, Little Baby", "One, Two, Buckle My Shoe",
  "Mary, Mary, Quite Contrary", "Old King Cole", "This Old Man", "Are You Sleeping? (Brother John)", "Johny Johny Yes Papa (traditional chant)",
  "Teddy Bear, Teddy Bear, Turn Around", "The Muffin Man", "Here We Go Round the Mulberry Bush",
].map((n, i) => t(n, `Traditional English nursery rhyme. Level: ${i % 3 === 0 ? "Nursery (age 2–3)" : i % 3 === 1 ? "LKG (age 3–4)" : "UKG (age 4–5)"}.`, "English"));

const RHYMES_TE: KidsTopic[] = [
  t("చందమామ రావే (Chandamama Raave)", "Traditional Telugu lullaby rhyme about the moon. Traditional words only; verify.", "Telugu"),
  t("Original rhyme: Sankranti galipatam (kites)", "Original Telugu rhyme about colourful kites flying high in an open field with a grown-up.", "Telugu"),
  t("చిట్టి చిలకమ్మ (Chitti Chilakamma)", "Traditional Telugu rhyme about a little parrot. Traditional words only; verify.", "Telugu"),
  t("Original rhyme: Okati rendu (counting 1 to 10)", "Original Telugu counting rhyme, 1 to 10.", "Telugu"),
  t("చల్ చల్ గుర్రం (Chal Chal Gurram)", "Traditional Telugu rhyme about a horse ride. Traditional words only; verify.", "Telugu"),
  t("Original rhyme: Rangulu (colours)", "Original Telugu rhyme naming 7 colours with things of that colour.", "Telugu"),
  t("బుజ్జి మేక (Bujji Meka)", "Traditional Telugu rhyme about a little goat. Traditional words only; verify.", "Telugu"),
  t("Original rhyme: Maamidi pandu (mango)", "Original Telugu summer rhyme about the sweet mango.", "Telugu"),
  t("వాన వాన వల్లప్ప (Vaana Vaana Vallappa)", "Traditional Telugu rain rhyme. Traditional words only; verify.", "Telugu"),
  t("Original rhyme: Railu bandi (the train)", "Original Telugu rhyme about a train journey to Bamma's village.", "Telugu"),
  t("చెమ్మ చెక్క (Chemma Chekka)", "Traditional Telugu clapping game song. Traditional words only; verify. Show two children clapping.", "Telugu"),
  t("Original rhyme: Paddu pandla vaaram (days of the week)", "Original Telugu rhyme naming the seven days, Aadivaaram to Shanivaaram.", "Telugu"),
  t("ఏనుగమ్మ ఏనుగు (Enugamma Enugu)", "Traditional Telugu rhyme about the elephant. Traditional words only; verify.", "Telugu"),
  t("Original rhyme: Pallu tomukundam (brushing teeth)", "Original Telugu rhyme about brushing teeth morning and night.", "Telugu"),
  t("గుడు గుడు గుంచం (Gudu Gudu Gunjam)", "Traditional Telugu children's game song. Traditional words only; verify.", "Telugu"),
  t("Original rhyme: Maa kutumbam (my family)", "Original Telugu rhyme: Amma, Naanna, Akka, Anna, Thatha, Bamma.", "Telugu"),
  t("అమ్మ ఆవు ఇల్లు ఈగ (Amma Aavu Illu Eega)", "Traditional Telugu alphabet chant (Achulu with words). Traditional words only; verify.", "Telugu"),
  t("Original rhyme: Kaagitham padava (paper boat)", "Original Telugu rhyme about a paper boat in a rain puddle, with an adult nearby.", "Telugu"),
  t("ఒప్పుల కుప్ప (Oppula Kuppa)", "Traditional Telugu spinning game song. Traditional words only; verify.", "Telugu"),
  t("Original rhyme: Badi gantalu (school bell)", "Original Telugu rhyme about going happily to school.", "Telugu"),
  t("Vemana padyam for children", "One short, well-known Vemana poem (17th century, public domain) sung slowly, with its meaning explained simply. Choose one about truth or kindness; give me the original words to verify.", "Telugu"),
  t("Original rhyme: Chandamama, chukkalu (moon and stars lullaby)", "Original calm Telugu bedtime rhyme.", "Telugu"),
  t("Sumathi Satakam padyam for children", "One short, well-known Sumathi Satakam poem (public domain) sung slowly, with its meaning explained simply. Give me the original words to verify.", "Telugu"),
  t("Original rhyme: Mana palle (our village)", "Original Telugu rhyme about the village: fields, cows, well, temple bells.", "Telugu"),
  t("Original rhyme: Snehithulu (friends)", "Original Telugu rhyme about playing and sharing with friends.", "Telugu"),
  t("Original rhyme: Snaanam (bath time)", "Original Telugu bath-time rhyme with bubbles.", "Telugu"),
];

const HABITS: KidsTopic[] = [
  "Brushing teeth morning and night", "Washing hands with soap", "Taking a bath every day", "Eating vegetables", "Drinking enough water", "Sleeping on time",
  "Waking up early", "Putting toys away", "Saying please and thank you", "Sharing with friends", "Waiting for your turn", "Saying sorry",
  "Using a soft voice indoors", "Respecting elders (namaste)", "Helping at home", "Not wasting food", "Saving water (closing the tap)", "Switching off lights and fans",
  "Putting rubbish in the dustbin", "Covering your mouth when you sneeze or cough", "Staying away from electric sockets (shown safely)", "Holding a grown-up's hand on the road",
  "Not going anywhere with strangers", "Never playing with matches or fire (shown safely)", "Sitting properly while eating", "Chewing food slowly",
  "Not too many sweets and chips", "Reading books every day", "Less screen time, more play", "Playing outside", "Being kind to animals", "No teasing or name-calling",
  "Telling the truth", "Using words, not hands, when angry", "Listening carefully", "Keeping promises", "Saving coins in a piggy bank", "Watering plants",
  "Keeping shoes in their place", "Folding clothes", "Using the toilet and flushing", "Washing hands after the toilet", "Using a handkerchief, not fingers, for the nose",
  "Wearing a seatbelt in the car", "Staying close to parents in crowds", "Packing the school bag the night before", "Saying thank you before meals", "Caring for someone who is unwell",
  "Being patient", "Cleaning up after playing", "Asking before taking", "Including everyone in games",
].map((h) => t(h, `Good habit: ${h.toLowerCase()}. Show the not-so-good way first (gently, harmlessly), then the good way.`));

const COLOURS: KidsTopic[] = [
  t("Red", "Things that are red: apple, tomato, strawberry, fire engine, rose, chilli, ladybird, red ball"), t("Blue", "Sky, sea, blueberries, blue car, peacock neck, kingfisher, blue bucket, blue umbrella"),
  t("Yellow", "Sun, banana, lemon, sunflower, school bus, mango, chick, yellow crayon"), t("Green", "Leaf, parrot, frog, grass, peas, cucumber, tree, green bangles"),
  t("Orange", "Orange fruit, carrot, pumpkin, marigold, tiger stripes, goldfish, orange kite, papaya"), t("Purple", "Grapes, brinjal, lavender, plum, jamun, purple balloon, onion, beetroot (purple-red)"),
  t("Pink", "Pink rose, lotus, flamingo, watermelon inside, pink ribbon, guava inside, piglet, cotton candy"), t("Brown", "Tree trunk, chocolate, bear, coconut, mud, dog, bread, potato"),
  t("Black and white", "Zebra, panda, piano keys, crow, milk, clouds, salt, black board, cow patches"), t("Grey", "Elephant, rain cloud, rock, pigeon, mouse, koala, steel glass, shark"),
  t("Gold and silver", "Gold bangles, sunflower centre, stars, silver spoon, silver anklet, coins, moon"), t("Colours of the rainbow", "Red, orange, yellow, green, blue, indigo, violet, in order, with things of each colour"),
  t("Mixing red and yellow", "Red + yellow = orange, shown with paint drops; things that are orange"), t("Mixing blue and yellow", "Blue + yellow = green, shown with paint drops; things that are green"),
  t("Mixing red and blue", "Red + blue = purple, shown with paint drops; things that are purple"), t("Colours of flowers", "Rose, marigold, lotus, jasmine, sunflower, hibiscus, lily, lavender, chrysanthemum, crossandra (kanakambaram)"),
  t("Colours of birds", "Peacock, parrot, crow, flamingo, kingfisher, sparrow, swan, oriole, pigeon, robin"), t("Colours of vehicles", "Red fire engine, yellow school bus, blue car, green auto, white ambulance, orange tractor, black bike"),
  t("Colours in the sky", "Blue day sky, white clouds, orange sunset, pink morning, dark night, silver moon, rainbow"), t("Light and dark colours", "Light blue and dark blue, light green and dark green, pink and red, with everyday things"),
  t("Circle and square", "Circle things (wheel, plate, clock, coin, ball); square things (window, box, chessboard, toast, tile)"), t("Triangle and rectangle", "Triangle things (samosa, roof, slice of watermelon, flag, mountain); rectangle things (door, book, phone, bed, train)"),
  t("Star, heart, oval and diamond", "Star in the sky, heart cookie, oval egg, diamond kite"), t("Colours at the vegetable market", "Every colour at a market stall"),
  t("Colours of Holi (safe colours)", "Gulal colours named one by one; natural colours from flowers; play safe: keep colours away from eyes and mouth, with grown-ups"), t("Colours and shapes revision quiz", "Gentle quiz on all the colours and shapes of the year"),
];

const FOOD: KidsTopic[] = [
  t("Fruits we eat every day", "Banana, Apple, Mango, Orange, Grapes, Papaya, Guava, Pomegranate, Watermelon, Pineapple"),
  t("Vegetables in our kitchen", "Tomato, Potato, Onion, Carrot, Brinjal, Cabbage, Cauliflower, Peas, Beans, Lady's finger"),
  t("Winter fruits", "Orange, Guava, Strawberry, Custard apple, Ber (regi pandu), Amla, Sapota, Kiwi, Sweet lime, Pear"),
  t("Leafy greens", "Spinach (palakura), Gongura, Methi, Coriander, Curry leaves, Mint, Amaranth (thotakura), Lettuce, Spring onion, Drumstick leaves"),
  t("Root vegetables", "Carrot, Radish, Beetroot, Potato, Sweet potato, Ginger, Onion, Garlic, Yam, Turnip"),
  t("Summer fruits", "Mango, Watermelon, Muskmelon, Jackfruit, Litchi, Jamun, Ice apple (thati munjalu), Cucumber, Banana, Sapota"),
  t("Gourds and vegetables that grow on vines", "Bottle gourd, Bitter gourd, Ridge gourd, Snake gourd, Pumpkin, Ash gourd, Cucumber, Ivy gourd (dondakaya), Chayote, Sponge gourd"),
  t("Beans and pods", "Green beans, Broad beans, Cluster beans (goru chikkudu), Peas, Drumstick, Lady's finger, Flat beans (chikkudu), Long beans, Soybean pods, Moong sprouts"),
  t("Colours of fruits", "Red apple, yellow banana, green grapes, orange orange, purple jamun, pink dragon fruit, brown sapota"),
  t("Colours of vegetables", "Red tomato, orange carrot, green beans, purple brinjal, white cauliflower, yellow corn, brown potato"),
  t("Fruit or vegetable?", "A fun quiz: tomato, cucumber, pumpkin, mango, brinjal, banana, lady's finger, apple, capsicum, papaya"),
  t("Where do fruits grow?", "On trees (mango, coconut), on vines (grapes, watermelon), on bushes (berries), under the ground (peanut), on plants (strawberry, pineapple)"),
  t("From seed to plant", "Plant a seed, water it, sprout, leaves, flower, fruit: show a tomato or bean plant growing slowly"),
  t("A trip to the Rythu Bazaar", "Chinni and Bamma buy fruits and vegetables at the farmers' market, naming each one and its colour"),
  t("A healthy plate", "Rice or roti, dal, vegetables, curd, a fruit: why each helps us grow, in simple words"),
  t("Sour fruits", "Lemon, Tamarind, Amla, Raw mango, Green apple, Orange, Kiwi, Star fruit, Sweet lime, Pomegranate (a little)"),
  t("Sweet fruits", "Mango, Banana, Sapota, Grapes, Custard apple, Watermelon, Jackfruit, Pear, Litchi, Papaya"),
  t("Fruits with one big seed", "Mango, Avocado, Peach, Plum, Litchi, Jamun, Cherry, Ber, Olive, Date"),
  t("Fruits with many seeds", "Watermelon, Papaya, Pomegranate, Guava, Custard apple, Kiwi, Strawberry (seeds outside!), Dragon fruit, Fig, Muskmelon"),
  t("Rainy season vegetables and fruits", "Corn on the cob, Jamun, Pear, Litchi, Plum, Bottle gourd, Bitter gourd, Ridge gourd, Lady's finger, Drumstick"),
  t("Grains", "Rice, Wheat, Ragi, Jowar, Bajra, Corn, Oats, Foxtail millet (korralu), Barley, from field to plate"),
  t("Pulses (dals)", "Toor dal, Moong dal, Chana, Masoor, Urad, Rajma, Peas, Peanuts, Soybean, Lobia (bobbarlu)"),
  t("Spices in our kitchen", "Turmeric, Cumin, Mustard seeds, Pepper, Cardamom, Cinnamon, Cloves, Coriander seeds, Chilli (look, don't touch eyes), Ginger"),
  t("Dry fruits and nuts", "Cashew, Almond, Raisin, Dates, Walnut, Pista, Fig, Peanut; say clearly: little children eat nuts only powdered or chopped by a grown-up, and some children are allergic"),
  t("Fruits A to Z", "One fruit or vegetable for as many letters as possible"),
  t("Fruit salad party (revision)", "Chitti and friends make a fruit salad with a grown-up, naming 10 fruits from the year"),
];

const KRISHNA = [
  "Baby Krishna crosses the Yamuna in a basket", "Krishna the butter lover (Makhan Chor)", "Yashoda sees the whole world in Krishna's mouth", "Krishna and the calves",
  "Krishna lifts Govardhan hill", "Krishna's flute and the happy cows", "Krishna and Balarama, best brothers", "Krishna and his friend Sudama", "The fruit seller's basket of jewels",
  "Krishna dances on Kaliya and the river becomes clean (gentle)", "Krishna's lunch picnic with the cowherd boys", "Krishna is tied with a rope by Yashoda (Damodara)", "Krishna and Arjuna: always do your best (Gita, for children)",
  "Krishna's wisdom: be kind to everyone", "Krishna and the peacock feather", "Little Krishna steals the gopis' butter pots (playful)", "Krishna's friend Uddhava", "Krishna and Draupadi's endless saree (gentle; help comes to those who pray)",
];
const RAMA = [
  "Prince Rama and his three brothers", "Rama learns from Guru Vasishtha", "Rama and Lakshmana help sage Vishwamitra (gentle)", "Rama lifts and strings Shiva's great bow",
  "Rama keeps his father's promise and goes to the forest", "Bharata keeps Rama's sandals on the throne", "Guha the boatman helps Rama cross the river", "Shabari's berries",
  "The little squirrel helps build the bridge (Ram Setu)", "Jatayu the brave bird (gentle)", "Rama meets Hanuman", "Rama's kindness to everyone, even animals",
  "Rama and Sita in the forest hut", "The golden deer (gentle; told without fear)", "Rama comes home to Ayodhya and lamps are lit", "Rama the fair and kind king", "Lakshmana, the loyal brother",
];
const HANUMAN = [
  "Baby Hanuman thinks the sun is a fruit (gentle)", "Hanuman receives blessings from the gods", "Hanuman learns from Surya Deva", "Hanuman meets Rama for the first time",
  "Hanuman's great leap across the ocean", "Hanuman finds Sita and gives Rama's ring", "Hanuman carries the mountain of healing herbs (Sanjeevani)", "Hanuman and Bheema: the old monkey's tail",
  "Hanuman's humility: strong but never proud", "Hanuman the helper of Sugriva", "Hanuman the messenger: speaking politely", "Hanuman and the little ones of the monkey army build the bridge",
  "Why Hanuman is called Bajrangbali", "Hanuman's devotion: Rama in his heart (told gently)", "Hanuman and the ocean's tests on the way to Lanka", "First lines of the Hanuman Chalisa (Tulsidas, public domain), sung slowly with meaning", "Hanuman, the strong and kind friend",
];
const DEVOTIONAL: KidsTopic[] = Array.from({ length: Math.max(KRISHNA.length, RAMA.length, HANUMAN.length) * 3 }, (_, i) => {
  const list = [RAMA, HANUMAN, KRISHNA][i % 3]!, name = ["Sri Rama", "Hanuman", "Sri Krishna"][i % 3]!;
  const title = list[Math.floor(i / 3)];
  return title ? t(title, `${name} story for young children. Traditional version, gentle telling, one clear value.`) : null;
}).filter((x): x is KidsTopic => !!x);

const BAMMA: KidsTopic[] = [
  ["The thirsty crow", "Aesop"], ["The monkey and the crocodile", "Panchatantra"], ["The lion and the mouse", "Aesop"], ["The hare and the tortoise", "Aesop"],
  ["Tenali Rama and the cats", "Tenali Rama"], ["The blue jackal", "Panchatantra"], ["The fox and the grapes", "Aesop"], ["The ant and the grasshopper", "Aesop"],
  ["The dog and its reflection", "Aesop"], ["Stone soup", "folk tale"], ["The four friends: deer, crow, mouse and tortoise", "Panchatantra"], ["The boy who cried wolf (gentle)", "Aesop"],
  ["Tenali Rama and the thieves who watered the garden", "Tenali Rama"], ["The goose that laid golden eggs", "Aesop"], ["The north wind and the sun", "Aesop"], ["The talkative tortoise (gentle)", "Panchatantra"],
  ["Birbal counts the crows", "Akbar and Birbal"], ["The town mouse and the country mouse", "Aesop"], ["The clever rabbit and the lion (gentle)", "Panchatantra"], ["The enormous turnip", "folk tale"],
  ["The monkey king's bridge", "Jataka"], ["The fox and the stork", "Aesop"], ["Tenali Rama and the brinjals", "Tenali Rama"], ["The bundle of sticks", "Aesop"],
  ["The little red hen", "folk tale"], ["The elephants and the mice", "Panchatantra"], ["Birbal's khichdi", "Akbar and Birbal"], ["The fox and the crow", "Aesop"],
  ["The quarrel of the quails", "Jataka"], ["The milkmaid and her pail", "Aesop"], ["The ugly duckling", "Hans Christian Andersen (1843)"], ["The rabbits and the elephant king", "Panchatantra"],
  ["Two friends and the bear", "Aesop"], ["Tenali Rama: a traditional story about cleverness", "Tenali Rama: choose a well-known one you can retell faithfully and say which"], ["The elves and the shoemaker", "Brothers Grimm"], ["The dove king and the mouse friend", "Panchatantra"],
  ["The longer line (Birbal)", "Akbar and Birbal"], ["The clever farmer and the bear: tops and bottoms", "folk tale"], ["The golden swan", "Jataka"], ["The brahmin and the goat (the three tricksters)", "Panchatantra"],
  ["The miser and his gold", "Aesop"], ["Tenali Rama: a traditional story about honesty", "Tenali Rama: choose a well-known one you can retell faithfully and say which"], ["The mouse who became a girl", "Panchatantra"], ["Birbal: a traditional story about wisdom", "Akbar and Birbal: choose a well-known one you can retell faithfully and say which"],
  ["Tenali Rama: a traditional story about the king's riddle", "Tenali Rama: choose a well-known one you can retell faithfully and say which"], ["Chitti learns to fly", "original Bamma story"], ["Gilli and the lost nut", "original Bamma story"], ["Pandu's long walk to the river", "original Bamma story"],
  ["Bujji's first rain", "original Bamma story"], ["The kind neighbour", "original Bamma story"], ["Tenali Rama and the proud scholar", "Tenali Rama"], ["Bamma's favourite story of the year", "original Bamma story: a gentle tale about gratitude"],
].map(([title, src]) => t(title!, `Source: ${src}. Bamma tells it in Telugu.`, "Telugu"));

const NUMBERS: KidsTopic[] = [
  t("Numbers 1 to 5", "1 to 5 with things to count"), t("Numbers 6 to 10", "6 to 10 with things to count"), t("Count 1 to 10 with fruits", "Counting fruits 1 to 10"),
  t("Zero: nothing at all", "What zero means, with an empty basket"), t("Numbers 11 to 20", "11 to 20 with things to count"), t("Countdown 10 to 1", "Counting backwards for a toy rocket launch"),
  t("Count to 20 with animals", "Counting animals 1 to 20"), t("Numbers 21 to 30", "21 to 30"), t("Counting by tens to 100", "10, 20, 30 … 100 with bundles of ten sticks"),
  t("Counting by twos", "2, 4, 6 … 20 with pairs of shoes and socks"), t("Counting by fives", "5, 10 … 50 with fingers on hands"), t("Before and after", "Which number comes before and after: 1 to 20"),
  t("More and less", "Which group has more, which has less"), t("Big and small", "Big and small things, then biggest and smallest"), t("Tall and short", "Tall and short things, then tallest and shortest"),
  t("Adding with fingers (up to 5)", "1 + 1, 2 + 1 … up to 5, with fingers and fruits"), t("Adding up to 10", "Simple sums up to 10 with pictures"), t("Taking away (up to 5)", "Birds fly away from a tree: 5 − 1, 4 − 2 …"),
  t("First, second, third", "Ordinal numbers with a running race of animals (everyone gets a clap)"), t("Days of the week", "Seven days in order, with what Chinni does each day"), t("Months of the year", "Twelve months in order, with a festival or season for each"),
  t("Telling time: o'clock", "Clock hands and o'clock times through Chinni's day"), t("Our money: coins and notes", "Indian coins and notes, counting with a toy shop"), t("Count the shapes", "How many circles, squares and triangles in a picture"),
  t("Numbers 31 to 50", "31 to 50"), t("Numbers revision quiz", "Gentle quiz on all the numbers of the year"),
];

const ALPHABETS: KidsTopic[] = [
  t("English letters A, B, C", "A, B, C with words and pictures", "English"), t("Telugu Achulu part 1: అ to ౠ", "అ ఆ ఇ ఈ ఉ ఊ ఋ ౠ with a word for each", "Telugu"),
  t("English letters D, E, F", "D, E, F", "English"), t("Hindi Swar: अ to अः", "अ आ इ ई उ ऊ ऋ ए ऐ ओ औ अं अः with a word for each", "Hindi"),
  t("English letters G, H, I", "G, H, I", "English"), t("Telugu Achulu part 2: ఎ to అః", "ఎ ఏ ఐ ఒ ఓ ఔ అం అః with a word for each", "Telugu"),
  t("English letters J, K, L", "J, K, L", "English"), t("Hindi Vyanjan part 1: क to ञ", "क ख ग घ ङ च छ ज झ ञ", "Hindi"),
  t("English letters M, N, O", "M, N, O", "English"), t("Telugu Hallulu part 1: క to ఞ", "క ఖ గ ఘ ఙ చ ఛ జ ఝ ఞ", "Telugu"),
  t("English letters P, Q, R", "P, Q, R", "English"), t("Hindi Vyanjan part 2: ट to न", "ट ठ ड ढ ण त थ द ध न", "Hindi"),
  t("English letters S, T, U", "S, T, U", "English"), t("Telugu Hallulu part 2: ట to న", "ట ఠ డ ఢ ణ త థ ద ధ న", "Telugu"),
  t("English letters V, W, X", "V, W, X", "English"), t("Hindi Vyanjan part 3: प to ज्ञ", "प फ ब भ म य र ल व श ष स ह क्ष त्र ज्ञ", "Hindi"),
  t("English letters Y, Z and the A to Z song", "Y, Z, then all letters A to Z in an original chant", "English"), t("Telugu Hallulu part 3: ప to వ", "ప ఫ బ భ మ య ర ల వ", "Telugu"),
  t("English vowels A, E, I, O, U", "The five vowels with words", "English"), t("Telugu Hallulu part 4: శ to ఱ", "శ ష స హ ళ క్ష ఱ", "Telugu"),
  t("Phonics sounds A to M", "Letter sounds, not names", "English"), t("Telugu Gunintalu: క కా కి కీ", "Gunintam of క with words", "Telugu"),
  t("Phonics sounds N to Z", "Letter sounds, not names", "English"), t("Telugu Aksharalu revision", "All achulu and hallulu in order", "Telugu"),
  t("Hindi Varnamala revision", "All swar and vyanjan in order", "Hindi"), t("English A to Z revision quiz", "Gentle quiz on all the letters", "English"),
];

/* Festival specials on their dates for 2027 (dates from Indian panchang calendars; check them each year). */
const FESTIVALS_2027: Record<string, KidsTopic> = {
  "2027-01-01": t("Happy New Year with Chitti", "New year wishes, the twelve months, and one good habit to start the year"),
  "2027-01-14": t("Bhogi", "Bhogi for children: cleaning the home, giving away things we don't need, bhogi pallu blessing for little ones. Grown-ups look after the bonfire; children watch from far away", "Telugu"),
  "2027-01-15": t("Makara Sankranti", "Muggulu, kites in open fields with grown-ups, gangireddu, haridasu, new rice and sweets like ariselu", "Telugu"),
  "2027-01-16": t("Kanuma", "Thanking cows and bulls: decorating them, feeding birds and animals", "Telugu"),
  "2027-01-26": t("Republic Day", "Our national flag and its colours, singing together, being a good citizen (simple and respectful)"),
  "2027-03-06": t("Maha Shivaratri", "A simple, gentle introduction to Lord Shiva and his family: Parvati, Ganesha, Kartikeya and Nandi"),
  "2027-03-22": t("Holi", "Holi with safe, natural colours: water and colours away from eyes and mouth, playing kindly"),
  "2027-04-07": t("Ugadi", "Telugu New Year: Ugadi pachadi and its six tastes, new clothes, mango leaves at the door", "Telugu"),
  "2027-04-15": t("Sri Rama Navami: the birth of Rama", "Rama's birth in Ayodhya, the celebrations, panakam and vadapappu"),
  "2027-04-20": t("Hanuman Jayanti: the birth of Hanuman", "Baby Hanuman's birth and why everyone loves him"),
  "2027-06-05": t("World Environment Day", "Plant a tree, save water, keep our street clean"),
  "2027-06-21": t("Yoga for kids", "5 easy, safe yoga poses named after animals (cat, cobra, butterfly, tree, mountain), done slowly with a grown-up"),
  "2027-08-15": t("Independence Day", "Our flag, freedom, and saying thank you to people who help our country (simple and respectful)"),
  "2027-08-17": t("Raksha Bandhan", "Brothers and sisters, rakhi, caring for each other"),
  "2027-08-25": t("Sri Krishna Janmashtami: the birth of Krishna", "Krishna's birth, little Krishna footprints, uttiyadi (dahi handi, shown safely with grown-ups)"),
  "2027-09-04": t("Vinayaka Chavithi", "Ganesha and his mouse, the clay Ganesha, the 21 leaves (patri), modakam and undrallu"),
  "2027-09-05": t("Teachers' Day", "Thank you, teachers: what teachers do and how we show respect"),
  "2027-10-02": t("Gandhi Jayanti", "Gandhiji's simple lessons: truth, kindness, and keeping our surroundings clean"),
  "2027-10-09": t("Dasara (Vijayadashami)", "Good wins over bad, Bommala koluvu (doll display), Saraswati and new learning"),
  "2027-10-29": t("Diwali", "Lamps, rangoli and sweets; crackers only by grown-ups, far away from children; caring for animals' ears"),
  "2027-11-14": t("Children's Day", "A celebration of children: games, drawings and kindness"),
  "2027-12-25": t("Christmas", "Christmas for children: the star, the tree, carols and sharing gifts"),
  "2027-12-31": t("Goodbye 2027!", "A happy recap of the year's favourite animals, rhymes and stories"),
};

/* ------------------------------------------------------------------ */
/* The plan                                                             */
/* ------------------------------------------------------------------ */

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Which series runs on each weekday (0 = Sunday). Alternating slots switch every week. */
const SLOT: Array<[KidsSeries, KidsSeries]> = [
  ["numbers", "alphabets"], // Sunday
  ["animals", "animals"], // Monday
  ["rhymes_en", "rhymes_te"], // Tuesday
  ["habits", "habits"], // Wednesday
  ["colours", "food"], // Thursday
  ["devotional", "devotional"], // Friday
  ["bamma", "bamma"], // Saturday
];
const LISTS: Record<Exclude<KidsSeries, "festival">, KidsTopic[]> = {
  animals: ANIMALS, rhymes_en: RHYMES_EN, rhymes_te: RHYMES_TE, habits: HABITS, colours: COLOURS, food: FOOD, devotional: DEVOTIONAL, bamma: BAMMA, numbers: NUMBERS, alphabets: ALPHABETS,
};

/** Every day of the year with its series, language and topic. */
export function buildKidsYear(year = 2027): KidsDay[] {
  const out: KidsDay[] = [];
  const used: Record<string, number> = {};
  const start = Date.UTC(year, 0, 1);
  const festivals = year === 2027 ? FESTIVALS_2027 : {};
  for (let i = 0; ; i++) {
    const d = new Date(start + i * 86400000);
    if (d.getUTCFullYear() !== year) break;
    const date = d.toISOString().slice(0, 10), dow = d.getUTCDay(), week = Math.floor(i / 7);
    const weekLanguage = KIDS_LANGUAGES[week % 3]!;
    const fest = festivals[date];
    let series: KidsSeries, topic: KidsTopic;
    if (fest) { series = "festival"; topic = fest; }
    else {
      series = SLOT[dow]![week % 2]!;
      const list = LISTS[series as Exclude<KidsSeries, "festival">];
      const n = used[series] ?? 0;
      used[series] = n + 1;
      topic = list[n] ?? t(`${SERIES_DEF[series].label}: favourites revision`, `Revisit two favourite ${SERIES_DEF[series].label.toLowerCase()} topics from this year in a fresh way, with new examples.`);
    }
    out.push({
      date, weekday: WEEKDAYS[dow]!, series, seriesLabel: SERIES_DEF[series].label, promptKey: promptKey(series),
      language: topic.language ?? weekLanguage, fixedLanguage: !!topic.language, title: topic.title, details: topic.details,
    });
  }
  return out;
}

/** A day's ready-to-paste prompt. Pass the owner's edited series template to use it instead of the library text. */
export function kidsDayPrompt(day: KidsDay, opts: { language?: KidsLanguage; template?: string } = {}): string {
  const body = opts.template ?? SERIES_DEF[day.series].body;
  const date = new Date(`${day.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const v: Record<string, string> = { date, language: opts.language ?? day.language, title: day.title, details: day.details };
  return body.replace(/\{\{(\w+)\}\}/g, (m, k: string) => v[k] ?? m);
}
