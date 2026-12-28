import type { AspectRatio } from "./providers/types";

export type ThemeCategory = "photoreal" | "stylized" | "card";

/**
 * Structured prompt spec. The composer in `src/lib/prompts.ts` weaves these
 * fields, plus `theme.name` and `theme.blurb`, into the final prompt.
 *
 * CONVENTION — read this before adding a new theme:
 *
 * - Each field below describes ONLY its own aspect (medium, optics, light,
 *   aesthetic). Do NOT describe the roster here: no counts ("up to five
 *   family members"), no pet mentions ("optionally with one dog"), no
 *   "uploaded" wording. The roster (people + pets + counts + identities)
 *   is generated dynamically by `buildRosterDirective` in prompts.ts from
 *   whatever the user selected, and is appended to every prompt.
 *
 * - Card themes that need a greeting set `acceptsCardText: true` on the
 *   Theme; the text is rendered by `buildCardTextDirective` and does not
 *   belong in any spec field.
 *
 * - The composer rewrites occurrences of "family"/"everyone" inside these
 *   fields to neutral "group"/"subjects" wording. Either original word is
 *   fine; prefer "family" in prose since it reads naturally.
 *
 * - If you write a roster detail into a spec field anyway it will fight
 *   the dynamic roster directive and the model may add or substitute
 *   subjects (e.g. swap a cat for a person to match hardcoded "five
 *   family members" wording). Don't.
 */
export type PromptSpec = {
  /** Medium + aspect ratio as a single crisp handle. e.g. "A 3:2 cinematic color photograph". */
  assetType: string;
  /** Setting, mood, and environment. No crop, pose, subject scale, or roster references. */
  scene?: string;
  /** Camera, lens, angle, framing. For non-photo themes: viewpoint / engine. No roster references. */
  camera: string;
  /** Composition geometry only. Pose, crop, subject scale, and negative space stay dynamic. */
  composition?: string;
  /** Direction + quality of light + mood. No roster references. */
  lighting: string;
  /** Film stock / rendering engine / texture / palette. No roster references. */
  style: string;
  /** IP, text, watermark, logo, and theme-specific safety constraints. */
  safety?: string;
};

export type Theme = {
  id: string;
  name: string;
  blurb: string;
  category: ThemeCategory;
  /**
   * Which provider should handle this theme. Every current theme uses
   * `"nanobanana"` (Nano Banana Pro on Replicate). The `"replicate"` variant
   * is retained in the union for future routing hooks but no built-in theme
   * currently targets it.
   */
  provider: "nanobanana" | "replicate";
  coverImage: string;
  aspectRatio: AspectRatio;
  supportsPets: boolean;
  /** Structured, framework-ordered prompt spec. The composer weaves these into prose. */
  spec: PromptSpec;
  /** For cards: whether to surface the "card text" input. */
  acceptsCardText?: boolean;
};

export const LUXURY_CARVED_NUMBER_BIRTHDAY_THEME_ID = "card-luxury-carved-number-birthday";

export function getRequiredCardTextError(
  theme: Pick<Theme, "id">,
  cardText?: string | null,
): string | null {
  if (theme.id !== LUXURY_CARVED_NUMBER_BIRTHDAY_THEME_ID) return null;

  const trimmed = cardText?.trim() ?? "";
  if (!trimmed) return "Add birthday card text with the age for this carved-number card.";
  if (!/\d/u.test(trimmed)) {
    return "Include the birthday age in the card text so the carved number is correct.";
  }
  return null;
}

export const THEMES: Theme[] = [
  // ─── Photoreal ───────────────────────────────────────────────────────
  {
    id: "golden-hour-beach",
    name: "Golden Hour Beach",
    blurb:
      "Warm, late-afternoon light on the sand. Linen and barefoot. Soft ocean in the background, long shadows, a little grain.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-golden-hour-beach.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 cinematic color photograph",
      camera:
        "Hasselblad medium format with an 80mm f/2.8 lens, medium-wide eye-level framing, subjects slightly off-center left",
      lighting:
        "late golden-hour sunlight backlighting the family with a bright rim on hair and shoulders, sand-bounced warm fill, long soft cast shadows across the beach",
      style:
        "Kodak Portra 400, subtle natural film grain, warm muted palette, gentle image-wide bloom, no oversaturation",
    },
  },
  {
    id: "autumn-cabin",
    name: "Autumn Cabin",
    blurb:
      "A wood-sided cabin on a crisp October morning. Knits, boots, coffee mugs. Breath visible in the cold air.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-autumn-cabin.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 warm documentary color photograph",
      camera:
        "Leica M6 on 35mm, 35mm Summilux f/2.0, natural medium framing just above eye-level, mild rule-of-thirds composition",
      lighting:
        "soft overcast north-facing daylight, gentle unidirectional fill from the sky, hint of amber bounce off the foliage, no direct sun",
      style:
        "Kodak Portra 400, characteristic warm-yellow midtones with soft teal shadows, organic film grain, honest un-retouched skin",
    },
  },
  {
    id: "kinfolk-kitchen",
    name: "Kinfolk Kitchen",
    blurb:
      "A quiet Sunday-morning kitchen. Flour dust in the light. Everyone doing something, no one posing.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-kinfolk-kitchen.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 candid documentary color photograph",
      camera:
        "Fuji GFX medium format, 63mm f/2.8, waist-level documentary framing, loose rule-of-thirds with negative space toward a window",
      lighting:
        "soft directional window light raking across the island, airy highlight roll-off, gentle wall bounce, no artificial fill",
      style:
        "Fuji Pro 400H muted highlights, soft magenta-to-green color palette, barely-there grain, airy Kinfolk-magazine sensibility",
    },
  },
  {
    id: "vintage-polaroid",
    name: "Vintage Polaroid",
    blurb:
      "Instant film, slightly faded. The kind of picture you'd find in a shoebox in your grandmother's attic.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-vintage-polaroid.jpg",
    aspectRatio: "1:1",
    supportsPets: true,
    spec: {
      assetType:
        "A 1:1 square vintage instant-film snapshot with a distinctive thick white paper border on the bottom",
      scene:
        "a cozy wood-paneled living room or sunlit home corner with warm nostalgic analog character",
      camera:
        "SX-70 Polaroid camera, fixed normal lens at arm's length, straight-on composition, gentle lens imperfections and corner falloff",
      lighting:
        "warm on-camera bulb flash with gentle balanced highlight roll-off on faces, rolled-off shadows behind, and sharp crisp facial detail",
      style:
        "SX-70 integral instant film, gentle vintage film softness around the background edges while keeping every face crisp and recognizable, milky contrast, warm yellow-green cast from aged chemistry, visible white-on-bottom paper border, minor handling scuffs",
    },
  },
  {
    id: "leibovitz-studio",
    name: "Studio",
    blurb:
      "Editorial, cinematic. A painted backdrop, theatrical side-light, everyone styled with intent.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-leibovitz.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 editorial magazine studio portrait",
      camera:
        "Hasselblad H6D-100c, 100mm f/2.8 lens, waist-up framing, classical triangular composition, shallow depth of field",
      lighting:
        "single large diffused key from camera-right at 45° Rembrandt angle, deep controlled falloff, subtle silver bounce fill, a hair light grazing shoulders",
      style:
        "digital medium format with a painterly chiaroscuro color grade, Kodak Portra 160 film emulation, rich creamy skin tones, gallery-print finish",
    },
  },
  {
    id: "stacked-love",
    name: "Stacked Love",
    blurb:
      "A close black-and-white studio portrait with faces gently stacked together. Soft smiles, white backdrop, timeless album-cover intimacy.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-stacked-love.jpg",
    aspectRatio: "2:3",
    supportsPets: false,
    spec: {
      assetType: "A 2:3 classic black-and-white studio family portrait",
      camera:
        "medium-format portrait camera with an 85mm lens, vertical close crop, faces layered in a gentle stacked pyramid composition, all selected people looking toward camera",
      lighting:
        "large softbox front light with delicate fill, clean white-to-light-gray studio backdrop, soft shadow falloff, bright eyes and flattering skin texture",
      style:
        "timeless monochrome silver-gelatin print, smooth midtone contrast, subtle natural grain, clean white background, no props, no color, polished album finish",
    },
  },
  {
    id: "wes-anderson",
    name: "Wes Anderson Symmetry",
    blurb:
      "Dead-center framing, pastel wardrobe. A dollhouse interior where everyone is oddly serious.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-wes-anderson.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 cinematic film still at a 1.85:1 aspect",
      camera:
        "Arri Alexa 35 with vintage Cooke S4 50mm prime, perfectly centered head-on composition, 1.85:1 flat crop",
      lighting:
        "even flat frontal soft key, zero dramatic shadow, gentle practical warm light sources visible in frame",
      style:
        "Kodak Vision3 250D color-negative LUT, pastel palette (butter yellow, salmon, mint, dusty pink), matte finish, storybook color grade reminiscent of Wes Anderson cinematography",
    },
  },
  {
    id: "national-geographic",
    name: "National Geographic Expedition",
    blurb: "On a windswept ridge at dawn. Technical outerwear, real weather, real awe.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-natgeo.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 documentary expedition photograph",
      camera:
        "Nikon Z9 with 24-70mm f/2.8, 35mm field of view, low three-quarter angle, subjects placed on the right third with the valley opening to the left",
      lighting:
        "low cold dawn sun breaking through cloud layers, long cool-blue shadows, warm sun kiss on the ridgeline, high shadow detail",
      style:
        "Kodak Ektachrome E100 emulation, rich saturated earth palette, subtle grain, high micro-contrast, National-Geographic-magazine color character",
    },
  },
  {
    id: "film-noir",
    name: "Film Noir",
    blurb: "Black-and-white, venetian-blind shadows. The family as an elegant mystery vignette.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-film-noir.jpg",
    aspectRatio: "2:3",
    supportsPets: false,
    spec: {
      assetType: "A 2:3 high-contrast black-and-white film photograph",
      camera:
        "Leica Monochrom with a 35mm Summilux f/1.4, three-quarter composition, low-key shadows dominating two thirds of the frame",
      lighting:
        "single hard-cut key from a window behind the venetian blind casting slatted venetian-blind shadows across the background wall, with clean controlled fill keeping every face clearly lit and recognizable, deep silver blacks",
      style:
        "Ilford HP5 Plus 400 pushed to 800, classic silver-gelatin film grain, deep shadow accents behind clearly lit faces, specular highlights on silk, classic noir tonal range",
    },
  },
  {
    id: "christmas-morning",
    name: "Christmas Morning",
    blurb: "The tree in the background, pajamas, warm lamplight. Somewhere between chaos and calm.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-christmas-morning.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 candid tender color photograph",
      camera:
        "Leica Q2 with its built-in 28mm Summilux f/1.7, low seated-level framing, loose composition with the tree and lights on the right third",
      lighting:
        "warm interior lamplight + string-light bokeh behind, gentle window fill from camera-left, overall low-key and cozy",
      style:
        "Cinestill 800T emulation, warm tungsten shadow roll, luminous highlight halation on the tree lights, soft organic grain",
    },
  },
  {
    id: "tuscan-summer",
    name: "Tuscan Summer",
    blurb:
      "Late afternoon on a stone villa terrace. Cypress trees, olive groves, warm limestone, linen and leather.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-tuscan-summer.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 editorial documentary photograph",
      camera:
        "Contax 645 medium format with an 80mm f/2 Zeiss Planar, chest-level framing, subjects placed left-of-center with the valley opening to the right",
      lighting:
        "warm Mediterranean low-angle sun from camera-right, soft limestone-bounced fill, long amber shadows across the terrace, pale blue sky",
      style:
        "Kodak Portra 400 medium format, creamy highlight roll-off, warm sun-washed palette, subtle grain, languid editorial mood",
    },
  },
  {
    id: "cherry-blossom",
    name: "Cherry Blossom",
    blurb: "Pink petals drifting in a Kyoto garden at spring's first warmth. Cotton, film, quiet.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-cherry-blossom.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 tender documentary color photograph",
      camera:
        "Pentax 67II medium format with a 105mm f/2.4 lens, three-quarter portrait framing, shallow depth compressing the blossom bokeh",
      lighting:
        "tranquil diffused morning light filtered through the canopy, soft dappled highlights on faces and petals drifting in the air",
      style:
        "Kodak Portra 160 medium format, softly desaturated Japanese spring palette — cream, blush, pale green — fine organic grain, poetic quiet",
    },
  },
  {
    id: "snowy-hygge",
    name: "Snowy Hygge",
    blurb:
      "A timber cabin doorway during a Scandinavian snowfall. Wool, lanternlight, breath in the cold.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-snowy-hygge.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 warm Nordic documentary photograph",
      camera:
        "Leica M10 with a 50mm Summilux f/1.4, natural chest-level composition, doorway acting as an internal frame around the family",
      lighting:
        "warm amber light spilling from the cabin interior and the lantern onto faces, cool-blue dusk snow light filling the exterior, highlights on falling snow",
      style:
        "Kodak Portra 400, characteristic warm-interior-against-cool-exterior tonal split, soft halation on the lantern, subtle grain, hygge palette",
    },
  },
  {
    id: "desert-santa-fe",
    name: "Desert · Santa Fe",
    blurb: "Adobe walls and open sky, the red earth of the American Southwest at dusk.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-desert-santa-fe.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 warm Southwest documentary photograph",
      camera:
        "Mamiya 7 medium format with an 80mm f/4, shoulder-level straight-on composition, generous sky in the upper third",
      lighting:
        "low-angle warm sun from camera-left, long dramatic shadows along the adobe, subtle warm bounce filling faces, cool dusk blue just starting in the sky",
      style:
        "Kodak Ektachrome E100 emulation, terracotta-forward palette with cobalt sky, rich micro-contrast, fine grain, Southwest editorial warmth",
    },
  },
  {
    id: "parisian-cafe",
    name: "Parisian Café",
    blurb:
      "A sidewalk table on a narrow cobblestone street. Croissants, espresso, old-world softness.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-parisian-cafe.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 editorial documentary photograph",
      camera:
        "Leica Q2 with its 28mm Summilux f/1.7, slight low angle from across the table, loose composition with the street opening behind",
      lighting:
        "soft overcast Paris morning light, cool white sky as the main source, gentle warm bounce from the limestone buildings, no direct sun",
      style:
        "Kodak Portra 400 with a cool-Paris grade, muted café-neutral palette, fine grain, documentary-elegant finish",
    },
  },
  {
    id: "new-york-city",
    name: "New York City",
    blurb:
      "Brooklyn Bridge underfoot, Manhattan behind them. Instantly New York, casual and cinematic.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-new-york-city.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 editorial documentary city photograph",
      camera:
        "Leica M10 with a 35mm Summilux f/1.4, eye-level walking composition, bridge cables as leading lines, skyline held soft but unmistakable behind the family",
      lighting:
        "late-afternoon golden city light from camera-left, warm bounce from the bridge deck, soft open shade on faces and a mild breeze in coats and hair",
      style:
        "Kodak Portra 400, fine film grain, warm city-neutral palette with denim and coffee-brown accents, polished documentary finish",
    },
  },
  {
    id: "paris-family-stroll",
    name: "Paris Family Stroll",
    blurb:
      "The Eiffel Tower close behind them, flowers and a baguette in hand. Elegant without feeling staged.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-paris-family-stroll.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 refined travel-documentary photograph",
      camera:
        "Leica Q2 with its 28mm Summilux f/1.7, waist-level walking composition, gentle motion in coats and scarves, Eiffel Tower filling much of the background while the family remains the focus",
      lighting:
        "soft golden Paris morning light with warm limestone bounce, gentle rim highlights, soft highlight roll-off and no harsh shadows",
      style:
        "Kodak Portra 400 with a cool cream-and-charcoal Paris palette, fine grain, understated editorial-travel polish",
    },
  },
  {
    id: "backyard-picnic",
    name: "Backyard Picnic",
    blurb:
      "A plaid blanket under the tree, lemonade, strawberries and the kind of laughter that needs no pose.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-backyard-picnic.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 bright family lifestyle photograph",
      camera:
        "Canon R5 with a 50mm f/1.8 lens, low blanket-level composition, family arranged in a loose circle with food in the foreground",
      lighting:
        "warm dappled afternoon light through leaves, soft grass-bounced fill, lively highlights on glass and fruit",
      style:
        "Kodak Portra 400, fresh green palette with coral, denim and picnic-red accents, fine grain, candid lifestyle warmth",
    },
  },
  {
    id: "sunday-sofa",
    name: "Sunday Sofa",
    blurb:
      "Rain on the window, blankets on the couch, a book open in someone's lap. Soft and close.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-sunday-sofa.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 cozy documentary interior photograph",
      camera:
        "Fuji GFX medium format with a 63mm f/2.8 lens, close chest-level composition from the coffee table, intimate framing with faces gathered around the book",
      lighting:
        "warm tungsten lamp glow mixed with cool rainy window light, gentle falloff into the shelves, soft shadows and a calm indoor mood",
      style:
        "Kodak Portra 800 emulation, cozy neutral palette with sage, rust and cream accents, visible fine grain, soft editorial intimacy",
    },
  },
  {
    id: "orchard-picking",
    name: "Orchard Picking",
    blurb:
      "Rows of apple trees, flannel layers, a wooden basket and one kid reaching for the best apple.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-orchard-picking.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 joyful early-fall documentary photograph",
      scene:
        "rows of autumn apple trees in a sunlit orchard, flannel layers, and wooden harvest baskets filled with fresh apples",
      camera:
        "Nikon Z8 with a 50mm f/1.8 lens, low eye-level composition down the orchard row, subjects on the right third with apples framing the foreground",
      lighting:
        "late-afternoon golden light filtering through branches, warm hair rim, gentle leaf-bounced fill and soft autumn haze",
      style:
        "Kodak Portra 400, crisp autumn palette of apple red, moss green, denim blue and warm amber, fine grain, joyful keepsake finish",
    },
  },
  {
    id: "lake-house",
    name: "Lake House",
    blurb: "The long wooden dock, warm water behind, a retriever at the edge. Summer ease.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-lake-house.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 warm summer-evening documentary photograph",
      scene:
        "a long weathered wooden dock over calm warm lake water at golden afternoon with quiet pine shoreline and summer ease",
      camera:
        "Contax 645 medium format with 80mm f/2, low eye-level framing along the length of the dock, horizon on the lower third",
      lighting:
        "low-angle golden sunset light from camera-right, warm sun skimming faces, pink-orange reflection on the water, long soft shadows down the dock",
      style:
        "Kodak Portra 400 medium format, languid summer-dusk palette, soft halation on the horizon, fine grain, nostalgic editorial finish",
    },
  },

  {
    id: "slim-aarons",
    name: "Slim Aarons Poolside",
    blurb:
      "Palm Springs at high noon. Mid-century luxury, a turquoise pool, palm shadows long across the deck.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-slim-aarons.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 high-society color photograph in the Slim Aarons tradition",
      camera:
        "Pentax 67 medium format with a 105mm f/2.4, slightly elevated three-quarter angle from the deck rail, generous breathing room around subjects",
      lighting:
        "high-noon Californian sun, hard architectural shadows raked across the deck, water-bounce highlights on faces, polarized cobalt sky",
      style:
        "Kodak Ektachrome E100 emulation, saturated mid-century palette of aqua, cream, terracotta and palm green, micro-contrast, Slim-Aarons high-society polish",
    },
  },
  {
    id: "y2k-disposable",
    name: "Y2K Disposable Flash",
    blurb:
      "On-camera flash, hot faces, slightly off-center. The kind of family pic stuck under a fridge magnet circa 2003.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-y2k-disposable.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 amateur snapshot from a single-use disposable camera",
      camera:
        "Kodak Funsaver disposable camera, fixed 32mm plastic lens at f/9, on-camera bulb flash, arm's-length framing",
      lighting:
        "direct on-camera flash balanced for even readable skin tones, rapid falloff into the background, natural clear eyes",
      style:
        "low-ISO drugstore-developed 35mm color print, nostalgic 35mm film grain with crisp recognizable faces, Y2K-era warm-magenta cast, visible date stamp in the lower-right corner reading a 2003 timestamp",
    },
  },
  {
    id: "coastal-grandmother",
    name: "Coastal Grandmother",
    blurb:
      "A linen-and-marble Hamptons kitchen, fresh hydrangeas, iced tea. The Nancy-Meyers movie still you wish you lived in.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-coastal-grandmother.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 lifestyle editorial photograph",
      camera:
        "Leica Q2 with its 28mm Summilux f/1.7, waist-level documentary framing, slight rule-of-thirds bias toward the dutch door",
      lighting:
        "soft directional white light from the dutch door, airy highlight roll on the marble, gentle sea-breeze diffused fill, no direct sun",
      style:
        "Kodak Portra 160, characteristic creamy-neutral palette of beige, ivory, oat and seafoam, fine grain, Nancy-Meyers magazine-editorial polish",
    },
  },
  {
    id: "amalfi-summer",
    name: "Amalfi Summer",
    blurb:
      "A Positano terrace at lunch — lemon prints, blue-and-white tile, the Tyrrhenian sea wide open behind.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-amalfi-summer.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 sun-drenched editorial photograph",
      camera:
        "Leica M10 with a 50mm Summilux f/1.4, eye-level slightly low angle from the table edge, generous sea opening on the right third",
      lighting:
        "high-key midday Italian sun, white limewash walls bouncing fill into faces, glittering specular highlights on glass and the sea",
      style:
        "Kodak Portra 400, sun-bleached Mediterranean palette of cobalt, white, lemon-yellow and bougainvillea-pink, fine grain, White-Lotus editorial polish",
    },
  },
  {
    id: "70s-station-wagon",
    name: "70s Station Wagon",
    blurb:
      "A wood-paneled wagon at a desert pull-off. Period-perfect wardrobe, a thermos, the open road behind.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-70s-station-wagon.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 vintage Americana road-trip photograph from circa 1976",
      camera:
        "Nikon F2 SLR with a 50mm f/1.4 Nikkor, eye-level three-quarter framing, the wagon angled to lead the eye toward the road",
      lighting:
        "low-angle golden afternoon sun from camera-right, warm dust haze in the air, long shadows trailing across the asphalt",
      style:
        "Kodachrome 64 emulation, characteristic deep reds, mustard yellows and forest greens, organic film grain, period-correct slightly-faded color cast",
    },
  },

  {
    id: "pop-icon-stage-portrait",
    name: "Pop Icon Stage Portrait",
    blurb:
      "A dramatic King of Pop Stage Portrait family shoot with glittering spotlights, sharp tailoring, moonlit floor glow, smoke, and IP-safe 1980s pop-superstar energy.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-pop-icon-stage-portrait.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 dramatic concert-stage editorial portrait",
      camera:
        "Hasselblad medium format with an 80mm lens, low three-quarter stage perspective, crisp faces with theater depth and clean performance-poster framing",
      lighting:
        "hard white follow-spot from above, cool moonlit stage-floor reflections, rim lights through cinematic smoke, deep high-contrast shadows with readable faces",
      style:
        "King of Pop Stage Portrait vibe, IP-safe 1980s pop superstar stage energy, no celebrity likeness, no names; coordinated 1980s pop-stage tailoring including vivid red-and-gold performance jackets and sparkling black-and-white stage outfits scaled naturally to each subject, coordinated stage accessories kept completely clear of eyes and faces; premium editorial quality",
    },
  },
  {
    id: "galactic-family-adventure",
    name: "Galactic Family Adventure",
    blurb:
      "A cinematic space-opera family portrait on a desert-world horizon with a starship-hangar atmosphere, twin suns, heroic rim light, and adventurous wonder.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-galactic-family-adventure.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 cinematic space-adventure family portrait",
      camera:
        "large-format digital cinema camera with a 40mm anamorphic lens, heroic vertical group framing, desert horizon and starship-hangar silhouettes layered behind the cast",
      lighting:
        "low twin-sun golden backlight, cool blue hangar fill, glowing rim light on shoulders and hair, atmospheric dust haze with readable skin tones",
      style:
        "original space-opera production still, sand, bronze, indigo and starlight palette, practical weathered travel wardrobe, no franchise symbols, no glowing combat props, no character costumes",
      safety:
        "original space-adventure design only, no franchise symbols, no recognizable characters, no battle props, no military insignia, no logos, no text, no watermark",
    },
  },
  {
    id: "little-boo-pastel-halloween",
    name: "Little Boo Pastel Halloween",
    blurb:
      "A cute pastel Halloween portrait with pale pumpkins, friendly sheet-ghost decorations, cozy layers, and soft candy color.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-little-boo-pastel-halloween.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 cute pastel Halloween family photograph",
      scene:
        "a cozy porch or bright studio with pastel pumpkins, smiling carved-pumpkin decor, simple friendly sheet-ghost decorations, soft candy-color props and warm home texture",
      camera:
        "digital medium-format camera with a 50mm lens, clean lifestyle portrait perspective, decorations framing the group without crowding faces",
      composition:
        "soft seated-and-standing portrait arrangement with cheerful decor around the edges, uncluttered face sightlines and stable print margins",
      lighting:
        "large soft window light mixed with warm porch glow, pastel highlight rolloff, bright catchlights and gentle shadow detail",
      style:
        "cozy cute seasonal photography, pale orange, lavender, cream, peach, soft black and candy-pink accents, matching sweaters or pajamas, polished keepsake finish",
      safety:
        "cute and non-scary only, gentle decor, no startling tone, no fright-character styling, no licensed masks, no occult seriousness, no logos, no text, no watermark",
    },
  },
  {
    id: "iconic-crosswalk-album-cover",
    name: "Iconic Crosswalk Album Cover",
    blurb:
      "A clean editorial street-crossing portrait with classic 1960s music-magazine energy, soft overcast city light, stylish coats, and print-ready album-cover framing.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-iconic-crosswalk-album-cover.png",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 vertical text-free premium social teaser image",
      scene:
        "quiet London-like city zebra crosswalk, soft overcast daylight, clean editorial street-crossing portrait",
      camera:
        "medium-format film camera with a 50mm lens, straight-on street-level vertical perspective",
      composition:
        "side-oriented cinematic crosswalk walk, mostly side-facing bodies with slight natural face turns toward camera for readable faces, clean zebra-crossing geometry in the foreground",
      lighting:
        "soft overcast London-like city daylight, gentle pavement bounce fill, low contrast with crisp silhouettes and polished readable faces",
      style:
        "classic late-1960s British music-magazine energy, tailored coats and boots, muted black, cream, camel, gray and brick palette, subtle film grain, cinematic editorial realism, polished but natural family mood",
      safety:
        "original street scene, no exact album recreation, no band likeness, no logos, no text, no watermark, not a posed sidewalk fashion portrait",
    },
  },
  {
    id: "runway-editor-in-chief-family-editorial",
    name: "Runway Editor-in-Chief Family Editorial",
    blurb:
      "A polished high-fashion magazine family shoot with sharp tailoring, glossy editorial light, city office and runway mood, confident poses, and a luxury neutral palette.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-runway-editorial.png",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 polished high-fashion magazine family editorial",
      camera:
        "digital medium format with a 90mm portrait lens, refined vertical editorial framing, confident staggered poses with runway and city-office cues in the background",
      lighting:
        "glossy studio key light with crisp cheek highlights, soft fill, subtle rim on tailored silhouettes, reflective floor accents and controlled shadows",
      style:
        "luxury fashion editorial photography, ivory, charcoal, camel and glossy black palette, sharp tailoring, natural honest skin texture, crisp editorial finish, no movie-character styling",
    },
  },
  {
    id: "noughties-family-throwback",
    name: "Noughties Family Throwback",
    blurb:
      "Early-2000s family-photo energy with warm compact-camera flash, denim layers, playful mall-photo nostalgia, and a premium printable finish.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-noughties-family-throwback.png",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 early-2000s compact-camera family portrait",
      camera:
        "consumer digital compact camera at normal focal length, slight off-center candid framing, close enough for faces and outfit details with a nostalgic snapshot feel",
      lighting:
        "warm direct on-camera flash balanced with soft indoor ambient light, gentle red-orange highlights, mild background falloff",
      style:
        "premium noughties throwback photography, casual denim and layered knits, sticker-album and mall-photo mood, soft JPEG-era color character, polished for print, no phone-screen props",
    },
  },
  {
    id: "dockside-family-weekend",
    name: "Dockside Family Weekend",
    blurb:
      "Weathered planks, lake light, striped towels, canvas totes, and the easy rhythm of a long summer weekend by the dock.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-dockside-family-weekend.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 warm lakeside editorial family photograph",
      scene:
        "a quiet wooden dock at a lake house, still water, pine shoreline, folded towels, canvas totes, boat cushions and summer-weekend details without visible brands",
      camera:
        "Contax 645 medium format with an 80mm lens, low dock-level environmental portrait perspective, readable faces with water and shoreline context",
      lighting:
        "late-afternoon sun skimming across the lake, soft water-bounced fill, warm rim light on hair and shoulders, gentle highlight sparkle without blown-out whites",
      style:
        "Kodak Portra 400 medium format, lake blue, sun-faded red, towel stripe, pine green and warm cedar palette, relaxed documentary polish, no boat logos or marina branding",
    },
  },
  {
    id: "backyard-sports-day-portrait",
    name: "Backyard Sports Day Portrait",
    blurb:
      "A friendly backyard field day with clean jerseys, chalk lines, lawn games, ribbons, sneakers, and bright competitive joy.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-backyard-sports-day-portrait.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 upbeat backyard sports-day family photograph",
      scene:
        "a tidy backyard or neighborhood grass field set for a friendly family sports day, chalk lane marks, cones, ribbon markers, lawn-game props and blank athletic tops with no team identifiers",
      camera:
        "sports-lifestyle photographer perspective with a 35mm lens, low eye-level framing, enough space for full-body motion and readable faces",
      lighting:
        "bright late-morning sun softened by open shade, crisp grass bounce, clean rim highlights on active silhouettes and clear skin tones",
      style:
        "commercial lifestyle sports photography, fresh grass green, sky blue, white, red and sunny yellow accents, realistic motion, print-ready color, no club crests, sponsors, league marks or athlete likeness",
    },
  },
  {
    id: "slow-travel-summer-picnic",
    name: "Slow Travel Summer Picnic",
    blurb:
      "A checked blanket, market fruit, linen layers, paper maps, wildflowers, and unhurried travel light on a warm afternoon.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-slow-travel-summer-picnic.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 sunlit slow-travel picnic family photograph",
      scene:
        "a scenic summer picnic near a quiet meadow, canal path or village overlook, checked blanket, market fruit, paper maps, woven basket, wildflowers and simple travel details",
      camera:
        "Leica M10 with a 35mm Summilux lens, blanket-level documentary framing, relaxed environmental portrait with landscape and picnic textures held in balance",
      lighting:
        "soft golden afternoon light filtered through trees, grass-bounced fill, gentle haze in the background and flattering open shade on faces",
      style:
        "Kodak Gold 200 travel-photo warmth, cream linen, tomato red, meadow green, sky blue and sunflower yellow palette, natural grain, unhurried editorial keepsake finish",
    },
  },
  {
    id: "sunset-festival-family-glow",
    name: "Sunset Festival Family Glow",
    blurb:
      "String lights, paper lanterns, food-stall color, face-safe sparkle, and golden-hour festival warmth without the late-night edge.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-sunset-festival-family-glow.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 golden-hour outdoor festival family portrait",
      scene:
        "a family-friendly summer festival lane at sunset, string lights, paper lanterns, colorful fabric flags, simple food-stall shapes and soft crowd-free background atmosphere",
      camera:
        "digital medium-format portrait camera with a 55mm lens, vertical editorial framing, shallow depth of field with glowing lights and clean subject separation",
      lighting:
        "warm sunset backlight mixed with amber lantern glow, soft front fill for readable faces, gentle bokeh highlights and controlled contrast",
      style:
        "premium outdoor lifestyle photography, coral, teal, marigold, denim and warm cream palette, tasteful face-safe sparkle details, joyful print-ready glow, no alcohol cues, drug cues, logos or performer likeness",
    },
  },
  {
    id: "summer-color-pop-studio",
    name: "Summer Color Pop Studio",
    blurb:
      "A crisp studio portrait with bold summer color blocks, glossy props, bright wardrobe accents, and clean commercial polish.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-summer-color-pop-studio.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 high-key summer color-pop studio family portrait",
      scene:
        "a clean seamless studio with bold color-block panels, glossy beach-ball shapes, colorful beach props, striped mats and summer props without readable text or brands",
      camera:
        "digital medium-format camera with a 50mm lens, straight-on commercial studio framing, graphic spacing with crisp silhouettes and visible hands",
      lighting:
        "large high-key softboxes, polished catchlights, clean contact shadows on the cyclorama floor and saturated color reflections kept off skin tones",
      style:
        "bright commercial campaign photography, turquoise, cherry red, lemon yellow, white and grass green palette, glossy summer energy, natural facial detail",
    },
  },
  {
    id: "whimsical-adventure-postcard",
    name: "Whimsical Adventure Postcard",
    blurb:
      "A playful original travel postcard come to life with painted skies, oversized luggage, map edges, and storybook-adventure charm.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-whimsical-adventure-postcard.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 whimsical illustrated travel-postcard family portrait",
      scene:
        "an original storybook travel scene with rolling hills, a tiny station platform or scenic overlook, oversized luggage, map-border shapes and decorative postcard framing with no readable text",
      camera:
        "storybook illustration viewpoint with a gentle three-quarter perspective, clear character silhouettes, readable faces and a balanced postcard layout",
      lighting:
        "warm painted sunset wash, soft sky glow, gentle rim highlights and cheerful color separation across the scene",
      style:
        "hand-painted gouache and watercolor postcard texture, sky blue, leaf green, poppy red, butter yellow and warm paper palette, family-safe adventure mood, no franchise characters",
    },
  },
  {
    id: "retro-summer-postcard",
    name: "Retro Summer Postcard",
    blurb:
      "A sun-washed family vacation portrait with postcard color, retro stripes, summer linens, and soft film-camera nostalgia.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-retro-summer-postcard.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 nostalgic summer-postcard family photograph",
      scene:
        "a beach, lake, or picnic-safe summer backdrop with sun-faded towels, striped fabric, casual linen layers, warm sand or grass, and a clean print-ready vacation setting",
      camera:
        "35mm film camera with a 40mm lens, relaxed eye-level vacation portrait framing, postcard-balanced spacing with readable faces and a hint of scenic context",
      composition:
        "gentle diagonal spacing, clean printed-postcard margins, no app interface, no stickers, no readable captions",
      lighting:
        "warm late-afternoon sunlight with soft bounce fill, mild rosy highlight warmth, gentle haze and crisp facial detail without heavy filter effects",
      style:
        "retro summer travel photography, rose-tinted film warmth, cream, coral, sky blue, grass green and sun-yellow accents, subtle grain, polished keepsake finish",
      safety:
        "original vacation scene, no brand names, no recognizable social app interface, no celebrity likeness, no logos, no text, no watermark",
    },
  },
  {
    id: "toy-box-keepsake-portrait",
    name: "Toy-Box Keepsake Portrait",
    blurb:
      "A bright playroom keepsake portrait with wooden blocks, storybooks, handmade toys, soft primary color, and childlike wonder.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-toy-box-keepsake-portrait.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 whimsical playroom family keepsake portrait",
      scene:
        "a bright nursery or playroom with generic wooden blocks, handmade plush keepsakes, picture books, soft rugs, storage cubbies and tidy colorful childhood details",
      camera:
        "digital medium-format camera with a 45mm lens, low seated-level framing, playful environmental portrait perspective with clean face readability",
      composition:
        "balanced floor-level rug geometry, clear sightlines through the toy details, visible hands and uncluttered toy-box texture",
      lighting:
        "large soft window light with gentle wall bounce, bright catchlights, pastel shadow detail and no harsh flash",
      style:
        "premium keepsake lifestyle photography, soft primary colors, warm cream, maple wood, gentle blue and red accents, tactile nursery textures, print-ready polish",
      safety:
        "generic handmade toys only, no branded toy shapes, no franchise characters, no studio names, no mascot characters, no logos, no readable text",
    },
  },
  {
    id: "cool-blue-lake-day",
    name: "Cool Blue Lake Day",
    blurb:
      "A crisp cool-blue lake portrait with airy dock light, linen and denim styling, glacier-blue accents, and calm editorial freshness.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-cool-blue-lake-day.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 crisp cool-blue lakeside family photograph",
      scene:
        "a quiet lake dock or airy coastal overlook with still water, pale sky, weathered planks, clean towels, simple picnic details and calm summer freshness",
      camera:
        "Contax 645 medium format with an 80mm lens, eye-level editorial portrait framing, waterline and sky used as clean graphic layers",
      composition:
        "premium negative space, faces held in the brighter third, dock or shoreline lines guiding into the frame",
      lighting:
        "clean natural morning light, cool sky fill, subtle water bounce, dewy highlight freshness and crisp skin detail",
      style:
        "cool blue editorial photography, glacier blue, pale denim, white linen, cloud cream and soft silver palette, restrained contrast, print-ready premium finish",
      safety:
        "modest summer styling, no swimwear-forward posing, no revealing wardrobe, no brands, no logos, no text, no watermark",
    },
  },
  {
    id: "poetcore-family-library-portrait",
    name: "Poetcore Family Library Portrait",
    blurb:
      "A warm library portrait with oversized knits, vintage blazers, book props, handwritten card details, and soft literary intimacy.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-poetcore-family-library-portrait.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 warm literary-library family portrait",
      scene:
        "a cozy home library or study with wood shelves, stacked books, a writing desk, blank handwritten cards, messenger satchel details, oversized knits and vintage blazers",
      camera:
        "medium-format portrait camera with a 55mm lens, vertical waist-up to knee-up framing, intimate study-room depth and clear face priority",
      composition:
        "triangular portrait arrangement near a reading chair, desk or shelves, with book and letter details kept secondary",
      lighting:
        "soft window light through sheer curtains, warm desk-lamp glow, gentle amber fill across wood shelves and flattering falloff on faces",
      style:
        "literary editorial photography, wool, tweed, oxblood, parchment, moss green and warm walnut palette, quiet protagonist mood, gallery-print finish",
      safety:
        "original library setting, no author likeness, no public-figure resemblance, no readable copyrighted text, no brand logos, no watermark",
    },
  },
  {
    id: "burgundy-orchard-portrait",
    name: "Burgundy Orchard Portrait",
    blurb:
      "Deep orchard reds, cream knits, weathered crates, and late-season countryside warmth with a polished editorial finish.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-burgundy-orchard-portrait.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 late-season orchard family portrait",
      scene:
        "a quiet countryside orchard with burgundy foliage, dark-red fruit, weathered wooden crates, cream blankets, mossy grass and walnut-toned autumn details",
      camera:
        "medium-format camera with an 80mm portrait lens, eye-level environmental framing with readable faces and orchard rows held softly behind",
      composition:
        "gentle triangular grouping, crate and blanket details kept secondary, clean orchard depth and print-friendly margins",
      lighting:
        "soft overcast golden-afternoon light, warm foliage bounce, delicate rim highlights and clear natural skin detail",
      style:
        "editorial countryside photography, burgundy, oxblood, moss green, cream, walnut and muted gold palette, subtle film grain, gallery-print polish",
      safety:
        "modest seasonal styling, original orchard setting, no brand labels, no readable signage, no logos, no text, no watermark",
    },
  },
  {
    id: "poetcore-letter-portrait",
    name: "Poetcore Letter Portrait",
    blurb:
      "A warm writing-room portrait with blank stationery, sealed envelopes, pressed flowers, tweed, wool, and quiet literary intimacy.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-poetcore-letter-portrait.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 intimate literary writing-room family portrait",
      scene:
        "a quiet writing room with a wood desk, blank cream stationery, sealed envelopes, pressed flowers, shelves, wool textures, tweed layers and warm walnut details",
      camera:
        "digital medium-format portrait camera with a 65mm lens, vertical waist-up to knee-up framing with face priority and desk details in soft depth",
      composition:
        "balanced desk-side portrait geometry, blank stationery reserved as clean negative space only, letter props secondary and uncluttered",
      lighting:
        "soft window light mixed with a warm desk-lamp glow, gentle amber falloff, creamy highlights and refined shadow detail",
      style:
        "poetcore editorial photography, parchment, oxblood, moss green, walnut, ivory and muted brass palette, tactile paper and wool texture, print-ready finish",
      safety:
        "original literary setting, no author likeness, no public-figure resemblance, no readable writing, no brand logos, no watermark",
    },
  },
  {
    id: "opalescent-future-family",
    name: "Opalescent Future Family",
    blurb:
      "A serene near-future family portrait with pearl light, translucent panels, sculptural wardrobe, and soft iridescent color.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-opalescent-future-family.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 opalescent near-future family portrait",
      scene:
        "a serene near-future studio atrium with translucent opal panels, pearl acrylic furniture, soft botanical forms, luminous blank surfaces and clean reflective architecture",
      camera:
        "premium editorial camera perspective with a 50mm lens feel, straight-on airy framing with readable faces and gentle architectural depth",
      composition:
        "calm symmetrical spacing softened by curved opal forms, open luminous negative space and clean subject separation",
      lighting:
        "pearly daylight diffused through translucent panels, soft cyan and rose rim reflections, warm face fill and controlled highlights",
      style:
        "clean photoreal-futurist editorial finish, pearl white, opal cyan, soft rose, lavender, mint and warm ivory palette, elegant optimistic mood",
      safety:
        "original future setting, no dystopian cues, no weapons, no military styling, no screen text, no logos, no watermark",
    },
  },
  {
    id: "heirloom-brooch-studio",
    name: "Heirloom Brooch Studio",
    blurb:
      "A timeless studio portrait with velvet, pearl pins, antique-gold brooch accents, painterly light, and keepsake formality.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-heirloom-brooch-studio.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 heirloom studio family portrait",
      scene:
        "a refined portrait studio with a warm gray painted canvas backdrop, antique velvet chair, small jewelry tray, pearl pins, generic brooch accents and timeless formal textures",
      camera:
        "medium-format studio portrait camera with a 90mm lens, vertical classical framing, crisp faces and tasteful accessory detail",
      composition:
        "classic triangular arrangement around the velvet chair, jewelry details secondary, clean negative space and stable studio floor shadows",
      lighting:
        "large soft painterly key light from camera-right, gentle fill, subtle shoulder rim and controlled falloff across the painted backdrop",
      style:
        "heirloom editorial studio photography, muted ruby, pearl, charcoal, ivory, antique gold and warm gray palette, refined retouch, archival print finish",
      safety:
        "original studio styling, no monograms, no crest symbols, no brand jewelry marks, no readable text, no logos, no watermark",
    },
  },
  {
    id: "whimsical-big-top-family",
    name: "Whimsical Big-Top Family",
    blurb:
      "A cheerful big-top inspired family portrait with canvas stripes, round risers, bunting, warm bulbs, and playful storybook polish.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-whimsical-big-top-family.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 whimsical big-top inspired family portrait",
      scene:
        "a cheerful vintage big-top inspired studio set with cream canvas stripes, bunting, round risers, paper stars, velvet stools and warm bulb glow",
      camera:
        "storybook editorial camera viewpoint with a 45mm lens feel, medium-wide framing with readable faces and colorful set depth",
      composition:
        "playful staggered riser arrangement, curved stripe geometry, open stage-floor margins and clean sightlines through the props",
      lighting:
        "bright warm theatrical key light, soft fill, golden bulb bokeh and clear friendly facial detail without harsh shadows",
      style:
        "polished storybook-photo hybrid, coral, teal, butter yellow, cream, ruby and warm gold palette, joyful family-safe theatrical charm",
      safety:
        "no scary circus cues, no masks, no clown styling, no fire props, no readable signs, no logos, no text, no watermark",
    },
  },
  {
    id: "lantern-glow-gathering",
    name: "Lantern Glow Gathering",
    blurb:
      "A cozy early-evening gathering with paper lanterns, woven mats, blankets, garden greenery, and warm blue-hour glow.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-lantern-glow-gathering.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 warm lantern-lit family gathering portrait",
      scene:
        "a calm outdoor garden courtyard at early evening with paper lanterns, woven mats, warm blankets, simple ceramic cups, leafy branches and crowd-free depth",
      camera:
        "digital medium-format portrait camera with a 55mm lens, vertical environmental framing with readable faces and lantern glow surrounding the group",
      composition:
        "cozy seated-or-standing gathering geometry, lanterns used as soft foreground and background glow, clean negative space in the blue-hour sky",
      lighting:
        "amber lantern glow mixed with blue-hour ambient light, warm face fill, soft rim on hair and gentle bokeh highlights",
      style:
        "premium evening lifestyle photography, amber, coral, sage, warm cream, soft brown and twilight blue palette, gentle film grain, print-ready warmth",
      safety:
        "family-safe gathering mood, no alcohol cues, no drug cues, no flame hazards, no readable signs, no logos, no watermark",
    },
  },
  {
    id: "butter-yellow-summer-portrait",
    name: "Butter Yellow Summer Portrait",
    blurb:
      "Soft butter-yellow wardrobe notes, pale florals, sunlit linen, and relaxed summer brightness with a polished editorial finish.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-butter-yellow-summer-portrait.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 bright summer editorial family photograph",
      scene:
        "a sunny porch, garden path or coastal cottage setting with pale florals, linen textures, woven baskets and butter-yellow wardrobe accents",
      camera:
        "digital medium-format camera with a 55mm lens, relaxed eye-level portrait perspective, crisp faces with airy summer context",
      composition:
        "loose editorial grouping with breathable negative space, natural hand placement, clean sightlines and no crowded prop styling",
      lighting:
        "soft late-morning sunlight filtered through white curtains or light foliage, creamy bounce fill and gentle highlight rolloff",
      style:
        "premium summer lifestyle photography, butter yellow, white linen, hydrangea blue, leaf green and warm cream palette, natural skin texture, print-ready polish",
      safety:
        "modest summer wardrobe, no brand logos, no readable text, no celebrity likeness, no political symbols, no watermark",
    },
  },
  {
    id: "neo-deco-family-portrait",
    name: "Neo Deco Family Portrait",
    blurb:
      "A tasteful formal portrait with geometric fan arches, brass and chrome accents, velvet texture, and warm studio glamour.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-neo-deco-family-portrait.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 elegant neo-deco studio family portrait",
      scene:
        "a refined studio set with art-deco-inspired fan arches, geometric wall panels, brass and chrome accents, velvet texture, polished floor details and tasteful formal styling",
      camera:
        "digital medium-format portrait camera with an 80mm lens, vertical formal portrait framing with controlled depth and clear face priority",
      composition:
        "balanced symmetrical arch geometry, staggered formal portrait arrangement, negative space shaped by the geometric backdrop",
      lighting:
        "warm cinematic studio key light, soft fill, brass glints, gentle chrome rim highlights and controlled shadow detail",
      style:
        "neo-deco editorial portrait photography, cream, black, gold, emerald and deep plum accent palette, tasteful glamour, polished print finish",
      safety:
        "no nightlife setting, no alcohol props, no gambling references, no brand logos, no readable venue text, no designer references, no watermark",
    },
  },
  {
    id: "neo-deco-holiday-portrait",
    name: "Neo Deco Holiday Portrait",
    blurb:
      "A polished holiday portrait with geometric fan arches, brass and chrome accents, velvet texture, winter greenery, and warm studio glamour.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-neo-deco-holiday-portrait-winter.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 elegant neo-deco holiday family portrait",
      scene:
        "a refined holiday studio set with art-deco-inspired fan arches, geometric wall panels, brass and chrome accents, velvet texture, subtle winter greenery and polished floor details",
      camera:
        "digital medium-format portrait camera with an 80mm lens, vertical formal portrait framing with controlled depth and clear face priority",
      composition:
        "balanced symmetrical arch geometry, staggered formal portrait arrangement, negative space shaped by the geometric backdrop and greenery",
      lighting:
        "warm cinematic studio key light, soft fill, brass glints, gentle chrome rim highlights and controlled festive sparkle",
      style:
        "neo-deco holiday editorial photography, cream, black, gold, evergreen, cranberry and deep plum accent palette, tasteful glamour, polished print finish",
      safety:
        "original holiday studio styling only, no nightlife setting, no gambling references, no brand logos, no readable venue text, no designer references, no watermark",
    },
  },
  {
    id: "storybook-pen-pals",
    name: "Storybook Pen Pals",
    blurb:
      "A cozy letters-and-library portrait with vintage stationery, blank stamps, drawings, soft knits, and warm window light.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-storybook-pen-pals.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 cozy storybook pen-pal family portrait",
      scene:
        "a home library or writing desk with handwritten letters, blank stamps, vintage stationery, simple drawings, books, oversized knits, blazers and soft lived-in paper texture",
      camera:
        "medium-format portrait camera with a 55mm lens, vertical desk-side framing, intimate environmental depth and readable faces",
      composition:
        "warm triangular arrangement around the writing surface or shelves, letter and drawing details secondary, clear open space free of readable private information",
      lighting:
        "soft window light through sheer curtains, warm desk-lamp glow, gentle amber bounce from wood shelves and flattering facial falloff",
      style:
        "storybook editorial photography, parchment, walnut, moss green, oxblood, cream and faded blue palette, tactile paper grain, polished holiday-card potential",
      safety:
        "fictional stationery only, no real postal logos, no readable addresses, no private data, no copyrighted book text, no brand logos, no watermark",
    },
  },
  {
    id: "mystic-outlands-adventure",
    name: "Mystic Outlands Adventure",
    blurb:
      "A misty highland or enchanted-forest adventure with moss, soft fog, earth tones, and gentle explorer styling.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-mystic-outlands-adventure.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 misty outlands adventure family photograph",
      scene:
        "a safe highland trail or enchanted forest clearing with moss, ferns, soft fog, weathered stones, earth-tone layers, scarves, satchels and grounded traveler details",
      camera:
        "documentary adventure photographer perspective with a 35mm lens, eye-level environmental portrait framing with readable faces and stable trail footing",
      composition:
        "gentle path-leading composition, subjects held away from edges and hazards, layered forest depth with props and landscape kept secondary",
      lighting:
        "diffused overcast daylight through mist, soft green forest bounce, subtle warm fill on faces and delicate fog glow in the background",
      style:
        "magical but grounded outdoor photography, moss green, peat brown, lichen gray, heather, cream and muted gold palette, natural texture, print-ready wonder",
      safety:
        "safe trail setting only, no dangerous ledges, no fast water, no weapons, no scary creatures, no ominous threat, no logos, no watermark",
    },
  },
  {
    id: "galactic-glow-family-adventure",
    name: "Galactic Glow Family Adventure",
    blurb:
      "A cozy cosmic adventure with opalescent glow, stargazing wonder, moon-dust shimmer, and soft holographic accents.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-galactic-glow-family-adventure.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 opalescent cosmic family adventure portrait",
      scene:
        "a dreamy backyard stargazing setup or original cosmic studio set with starry sky, moon-dust shimmer, soft holographic accents, blankets, lantern-like glow and near-future wonder",
      camera:
        "digital cinema portrait camera with a 40mm lens, low eye-level adventure framing with sky context and clear readable faces",
      composition:
        "cozy crew grouping under a broad star field, luminous props kept secondary, clean silhouette separation and stable grounded poses",
      lighting:
        "soft blue-violet sky glow, pearly front fill, warm practical sparkle, gentle rim light and controlled highlights on holographic accents",
      style:
        "original cosmic lifestyle photography, opal, lavender, midnight blue, pearl, silver and warm amber palette, futuristic but cozy print-ready finish",
      safety:
        "original space-adventure design only, no franchise symbols, no recognizable characters, no weapons, no military insignia, no logos, no text, no watermark",
    },
  },
  {
    id: "scarf-garden-story",
    name: "Scarf Garden Story",
    blurb:
      "A breezy garden portrait with silk-scarf color, climbing greenery, dappled light, and storybook-summer ease.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-scarf-garden-story.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 garden-editorial family photograph",
      scene:
        "a leafy garden walkway with climbing greenery, simple flowers, linen layers and silk-scarf-inspired color accents used as wardrobe or picnic details",
      camera:
        "Fuji GFX medium format with a 63mm lens, vertical environmental portrait framing, faces prioritized against soft garden depth",
      composition:
        "gentle S-curve garden path composition, selected cast held in the brighter center third, scarf details secondary and not covering faces",
      lighting:
        "dappled open-shade sunlight, soft leaf-filtered highlights, warm garden bounce and clean facial detail",
      style:
        "romantic summer editorial photography, sage, poppy red, cream, pale yellow and soft blue accents, tactile fabric texture, refined keepsake finish",
      safety:
        "original scarf and garden styling only, no luxury-brand patterns, no logos, no readable text, no celebrity resemblance, no watermark",
    },
  },
  {
    id: "butter-yellow-summer-card",
    name: "Butter Yellow Summer Card",
    blurb:
      "Warm cream, butter-yellow accents, linen textures, soft summer light, and clean print-ready card space.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-butter-yellow-summer-card.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 warm summer family greeting-card portrait",
      scene:
        "a sun-washed cream porch, garden wall or airy cottage entry with pale flowers, linen textures, cotton layers, woven details and butter-yellow accent styling",
      camera:
        "digital medium-format camera with a 55mm lens, vertical card-ready portrait framing, crisp faces and refined lifestyle polish",
      composition:
        "balanced portrait-card layout with generous pale negative space reserved for typography, relaxed grouping, clear sightlines and no cluttered prop styling",
      lighting:
        "soft summer daylight filtered through white curtains or open shade, creamy bounce fill, gentle highlight rolloff and natural skin detail",
      style:
        "premium warm-weather card photography, butter yellow, sun-washed cream, white linen, pale floral green and soft gold palette, natural fabric texture, print-ready finish",
      safety:
        "original summer-card styling only, modest wardrobe, no swimwear-forward posing, no neon, no logos, no readable text besides provided card text, no watermark",
    },
  },
  {
    id: "joyful-photo-dump",
    name: "Joyful Photo Dump",
    blurb:
      "A polished candid family portrait with mid-laugh energy, soft flash, tiny motion, and layered snapshot-card charm.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-joyful-photo-dump.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 polished candid social-native family portrait",
      scene:
        "a bright home entry, sunlit stoop or clean sidewalk moment with layered blank snapshot cards, casual outfit texture and cheerful everyday movement",
      camera:
        "35mm lifestyle camera at close eye level, spontaneous mid-laugh framing with hands on shoulders and readable faces",
      composition:
        "organized snapshot-card layering behind the portrait, face-first grouping, gentle off-center crop and no collage elements covering expressions",
      lighting:
        "soft direct flash balanced with daylight, bright catchlights, controlled shadows and crisp facial detail with only subtle motion in hair or fabric",
      style:
        "premium casual flash photography, clean neutrals, denim blue, cream, soft green and warm skin tones, social-native polish, print-ready clarity",
      safety:
        "original candid-photo styling only, no celebrity likeness, no platform logos, no song names, no audio references, no alcohol cues, no readable text, no watermark",
    },
  },
  {
    id: "storybook-ocean-quest",
    name: "Storybook Ocean Quest",
    blurb:
      "A bright tide-pool adventure with watercolor ocean blues, seashell props, sketchbook details, and safe shoreline wonder.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-storybook-ocean-quest.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 bright watercolor storybook family adventure portrait",
      scene:
        "a safe shallow shoreline beside tide pools with seashells, sea-glass color, blank sketchbook pages, paper-map shapes and clear coastal sky",
      camera:
        "storybook illustration viewpoint with a gentle three-quarter shoreline perspective, readable faces and stable shallow-water posture",
      composition:
        "open-sky storybook layout with decorative shell and seaweed border details, the portrait action kept away from deeper water and clear central face space",
      lighting:
        "luminous coastal daylight, bright watercolor sky wash, soft ocean bounce and cheerful blue-green color separation",
      style:
        "watercolor and colored-pencil storybook rendering, ocean blue, sea-glass green, coral, sand, cream and sunlit yellow palette, polished printable keepsake texture",
      safety:
        "original ocean-story styling only, no franchise characters, no protected character cues, no deep-water danger, no cultural costume styling, no logos, no readable text, no watermark",
    },
  },
  {
    id: "summer-color-hunt",
    name: "Summer Color Hunt",
    blurb:
      "A playful outdoor color-search portrait with swatches, flowers, fruit, and bright discovery energy without app or brand cues.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-summer-color-hunt.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 playful outdoor color-hunt family photograph",
      scene:
        "a garden, park or backyard setup with simple color swatches, flowers, fruit bowls and chalk-free discovery props arranged like a family color scavenger hunt",
      camera:
        "commercial lifestyle camera with a 35mm lens, active eye-level framing with enough space for gestures and readable faces",
      composition:
        "bright color clusters balanced around the selected cast, props clearly secondary, no boards, posters or readable labels",
      lighting:
        "clear open-shade summer daylight, crisp catchlights, gentle grass bounce and clean saturated accents without harsh contrast",
      style:
        "fresh lifestyle photography, tomato red, lemon yellow, sky blue, leaf green and white accents, cheerful editorial polish, natural expressions",
      safety:
        "generic color-play setup, no social app interface, no logos, no readable text, no branded packaging, no watermark",
    },
  },
  {
    id: "poetcore-porch",
    name: "Poetcore Porch",
    blurb:
      "A cozy porch or garden-bench portrait with vintage layers, satchel details, stationery props, and late-afternoon letter mood.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-poetcore-porch.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 cozy literary-porch family portrait",
      scene:
        "a covered porch, garden bench or library-window threshold with soft plants, a satchel, generic books, stationery, blank letter paper and vintage blazer-cardigan layers",
      camera:
        "medium-format portrait camera with a 55mm lens, vertical porch-level framing, intimate environmental depth and clear face priority",
      composition:
        "relaxed seated-and-standing porch arrangement, props kept secondary, clean blank paper areas and no book covers facing camera",
      lighting:
        "late-afternoon porch shade with warm side light, soft window glow, gentle amber bounce and flattering falloff on faces",
      style:
        "warm literary editorial photography, tweed, wool, cardigan knit, parchment, garden green and walnut palette, handwritten-letter mood without readable marks, gallery-print finish",
      safety:
        "original cozy-porch styling only, no gloomy academic darkness, no author likeness, no smoking cues, no alcohol cues, no copyrighted book covers, no readable text, no watermark",
    },
  },
  {
    id: "family-watch-party",
    name: "Family Watch Party",
    blurb:
      "A cozy game-day living room portrait with blank banners, snacks, pillows, and team-color energy without real teams or logos.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-family-watch-party.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 cozy family watch-party photograph",
      scene:
        "a comfortable living room arranged for a family watch party, sofa blankets, snack bowls, blank pennants, color-block pillows and a soft TV glow with no visible screen content",
      camera:
        "documentary lifestyle camera with a 35mm lens, sofa-level environmental portrait framing, readable faces and warm room context",
      composition:
        "layered sofa grouping with snack table foreground kept tidy, blank decor areas only, no readable signs or scoreboards",
      lighting:
        "soft window light mixed with gentle screen-like blue fill and warm lamp glow, balanced skin tones and clear subject separation",
      style:
        "premium at-home lifestyle photography, navy, cream, red, green and warm wood palette, cozy energetic finish, no team identifiers",
      safety:
        "fictional watch party only, no real teams, no league names, no logos, no alcohol cues, no readable text, no watermark",
    },
  },
  {
    id: "ocean-explorer-card",
    name: "Ocean Explorer Card",
    blurb:
      "A cinematic deep-sea family expedition in classic walking suits, with clear helmet portraits and room for a greeting.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-ocean-explorer-card.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 3:2 cinematic deep-sea expedition greeting-card family portrait",
      scene:
        "the selected family walking together across a luminous deep-ocean floor in substantial classic atmospheric diving suits with large round brass-and-glass helmets, surrounded by pale sand, small coral formations, sea grass, gentle fish, drifting bubbles and a distant research submersible",
      camera:
        "cinematic eye-level full-body family portrait with the subjects large in frame, each real face clearly visible and brightly lit through a clean helmet window",
      composition:
        "the family occupies roughly 65 percent of the frame height as the clear focal point, walking together with natural connection and distinct body separation; modest uncluttered blue-water space remains for optional greeting text",
      lighting:
        "luminous underwater sunbeams, clear flattering face light inside every helmet, warm brass reflections and crisp blue-green water separation",
      style:
        "premium photorealistic editorial adventure photography, realistic heavy canvas suits, aged brass fittings, thick glass, deep ocean blue, sea-glass cyan, pale sand and restrained coral accents",
      safety:
        "safe and wondrous family expedition, original unbranded diving equipment, no distress, no threatening animals, no frightening imagery, no tiny silhouettes, no stationery mockup, no logos, no text except the user-supplied greeting, no watermark",
    },
  },
  {
    id: "time-travel-toy-shelf",
    name: "Time-Travel Toy Shelf",
    blurb:
      "A nostalgic shelf-world portrait with handmade toys, tiny eras, warm dust motes, and no branded characters.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-time-travel-toy-shelf.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType:
        "A 3:2 whimsical miniature toy-shelf portrait of the subjects transformed into handmade toy figurines",
      scene:
        "an imaginative toy shelf arranged like tiny time capsules, generic wooden toys, handmade blocks, blank book spines, paper stars and warm nostalgic keepsake objects",
      camera:
        "miniature-world camera perspective with shallow shelf depth, readable toy-figurine faces, tactile toy details and gentle scale play",
      composition:
        "the subjects reimagined as a small handmade toy-figurine group framed among shelf levels and toy vignettes, uncluttered face sightlines, decorative blank labels only",
      lighting:
        "warm window beam through dust motes, soft shelf shadows, cozy amber fill and polished subject clarity",
      style:
        "storybook miniature realism, carved wood and soft fabric doll textures, simplified button-like features adapted from each reference face, maple wood, faded primary colors, cream paper and warm amber palette, handmade texture, print-ready charm",
      safety:
        "transform people into original handmade toy figurines, do not render full-size real human people, generic handmade toys only, no branded toys, no copyrighted characters, no logos, no readable book titles, no watermark",
    },
  },
  {
    id: "retro-jazz-porch",
    name: "Retro Jazz Porch",
    blurb:
      "A relaxed porch portrait with vintage radio warmth, brass accents, striped shade, and family-safe backyard rhythm.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-retro-jazz-porch.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 retro porch family photograph",
      scene:
        "a shaded front porch or backyard stoop with a vintage-style radio, blank record sleeves, woven chairs, potted plants, brass-toned accents and striped awning shade",
      camera:
        "35mm film camera with a 45mm lens, relaxed porch-level portrait framing, readable faces with tactile home details",
      composition:
        "casual seated-and-standing porch arrangement, music props kept decorative, no readable album art or performer references",
      lighting:
        "late-afternoon porch shade with warm side light, soft amber bounce from wood surfaces and gentle filmic contrast",
      style:
        "retro editorial photography, olive, rust, cream, brass, denim and warm wood palette, subtle film grain, cozy musical mood",
      safety:
        "original music-inspired porch scene, no musician likeness, no album covers, no venue logos, no readable text, no alcohol cues, no watermark",
    },
  },
  {
    id: "future-glow-family",
    name: "Future Glow Family",
    blurb:
      "A clean optimistic tech-family portrait with pearl highlights, opalescent accessories, subtle chrome, and cool blue-lilac light.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-future-glow-family.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 clean futuristic studio family portrait",
      scene:
        "a bright modern studio with soft curved panels, pearl surfaces, subtle chrome accents, cool blue-lilac glow and playful metallic accessories",
      camera:
        "digital medium-format portrait camera with an 80mm lens, vertical studio framing, polished face-first arrangement and clean negative space",
      composition:
        "optimistic tech-portrait layout with curved architectural lines behind the group, metallic accessories kept secondary and natural body proportions preserved",
      lighting:
        "cool blue and lilac studio key light with soft warm fill, pearlescent rim highlights, controlled chrome reflections and clean catchlights",
      style:
        "near-future editorial photography, pearl white, opalescent pink, cool blue, soft lilac and subtle silver palette, natural skin texture, premium print finish",
      safety:
        "original future-studio styling only, no franchise cues, no aliens, no weapons, no dystopian atmosphere, no metallic skin distortion, no nightclub styling, no logos, no readable text, no watermark",
    },
  },
  {
    id: "heirloom-pin-portrait",
    name: "Heirloom Pin Portrait",
    blurb:
      "An elegant multi-generation family portrait with heirloom pin accents, neutral tailoring, subtle gold, and warm home-studio polish.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-heirloom-pin-portrait.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 elegant multi-generation family portrait",
      scene:
        "a warm studio or refined home interior with neutral tailoring, heirloom brooch and pin accents, subtle gold-crystal details, soft drapery and quiet framed-art shapes",
      camera:
        "medium-format portrait camera with a 75mm lens, vertical formal-yet-warm framing, refined seated-and-standing arrangement and crisp faces",
      composition:
        "premium print-ready portrait geometry with graceful tiering, uncluttered background, clear hands and subtle jewelry accents visible without dominating",
      lighting:
        "warm studio key light with soft fill, gentle home-interior shadows, gold-toned practical glow and polished skin detail",
      style:
        "premium heirloom portrait photography, ivory, taupe, warm gray, champagne gold and soft crystal highlights, neutral tailoring, timeless gallery-print finish",
      safety:
        "original heirloom styling only, no luxury brands, no funeral styling, no political insignia, no military insignia, no religious symbols unless user-provided, no logos, no readable text, no watermark",
    },
  },
  {
    id: "butter-yellow-picnic",
    name: "Butter Yellow Picnic",
    blurb:
      "A warm late-summer picnic portrait with butter-yellow accents, cream linens, fresh fruit, soft flowers, and golden family light.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-butter-yellow-picnic.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 warm late-summer picnic family photograph",
      scene:
        "a sunny park or garden picnic with a soft cream blanket, fresh fruit, simple flowers, woven basket details, airy greenery and butter-yellow wardrobe accents",
      camera:
        "digital medium-format camera with a 50mm lens, relaxed blanket-level editorial portrait framing with readable faces and natural hand placement",
      composition:
        "gentle picnic-blanket geometry, relaxed grouping with breathable negative space and props kept secondary to faces",
      lighting:
        "soft golden-hour sunlight filtered through leaves, creamy blanket bounce fill, warm rim highlights and polished natural skin detail",
      style:
        "premium family lifestyle photography, butter yellow, cream, soft white, leaf green, pale blue and fresh fruit color accents, subtle film grain, print-ready warmth",
      safety:
        "wholesome picnic styling only, no alcohol cues, no brand logos, no readable labels, no celebrity likeness, no watermark",
    },
  },
  {
    id: "paprika-plaid-autumn",
    name: "Paprika Plaid Autumn",
    blurb:
      "A pre-fall portrait in paprika, brick red, camel, denim, and subtle plaid layers with cozy outdoor warmth.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-paprika-plaid-autumn.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 cozy pre-fall family photograph",
      scene:
        "an early autumn path or porch with warm leaves, rustic wood, soft grasses, transitional layers, subtle neutral plaid and check textures",
      camera:
        "Contax 645 medium format with an 80mm lens, eye-level editorial portrait framing with warm environmental depth and crisp faces",
      composition:
        "staggered fall portrait arrangement, clean sightlines through leaf texture, natural spacing and visible hands",
      lighting:
        "soft overcast-golden afternoon light, warm leaf bounce, gentle rim highlights and balanced shadow detail for print",
      style:
        "warm pre-fall editorial photography, paprika, burnt orange, brick red, camel, denim blue, cream and walnut palette, refined natural grain",
      safety:
        "generic plaid and check patterns only, no designer references, no logos, no readable text, no celebrity likeness, no watermark",
    },
  },
  {
    id: "summerween-pumpkin-glow",
    name: "Summerween Pumpkin Glow",
    blurb:
      "A cute early-Halloween card with pastel pumpkins, friendly porch decorations, soft twilight, and warm lantern glow.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-summerween-pumpkin-glow.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 3:2 cute Summerween greeting-card family portrait",
      scene:
        "a warm porch at soft twilight with pastel pumpkins, friendly tiny ghost decorations, summer flowers, lanterns and clean greeting-card negative space",
      camera:
        "polished card-art camera perspective with a gentle eye-level porch composition, readable faces and clear separation from decorative pumpkins",
      composition:
        "stable family-card layout with open pale wall or twilight sky reserved for supplied greeting text, decorations framing the edges",
      lighting:
        "warm porch lantern glow mixed with soft lavender twilight, flattering face fill, gentle pumpkin highlights and cozy print contrast",
      style:
        "cute seasonal card photography, peach, pumpkin orange, butter yellow, lavender, cream and soft green palette, whimsical and age-appropriate polish",
      safety:
        "playful porch decorations only, no frightening masks, no sharp props, no injury effects, no threatening scene, no famous character costumes, no logos, no watermark",
    },
  },
  {
    id: "woodland-storybook-companions",
    name: "Woodland Storybook Companions",
    blurb:
      "A warm woodland storybook portrait with friendly oversized trees, mossy paths, wildflowers, cozy adventure layers, and soft illustrated polish.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-woodland-storybook-companions.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 original woodland storybook family portrait",
      scene:
        "an enchanted woodland path with oversized friendly trees, moss, wildflowers, warm sunbeams, rounded roots and cozy adventure wardrobe details",
      camera:
        "storybook illustration viewpoint with a gentle three-quarter path perspective, readable faces and clear character silhouettes",
      composition:
        "curving woodland path leading through the frame, friendly tree shapes creating a natural arch and open light around the group",
      lighting:
        "warm magical sunlight through leaves, soft golden rim highlights, luminous green bounce and cheerful color separation",
      style:
        "polished illustrated-photo hybrid with gouache texture, moss green, bark brown, butter yellow, wildflower color and warm paper tones, family-safe adventure charm",
      safety:
        "original woodland story only, no movie or book character cues, no recognizable costumes, no battle props, no dark ritual symbols, no logos, no text, no watermark",
    },
  },
  {
    id: "storybook-forest-family-adventure",
    name: "Storybook Forest Family Adventure",
    blurb:
      "A warm enchanted-forest adventure with oversized friendly trees, mossy paths, wildflowers, and original storybook polish.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-storybook-forest-family-adventure.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 original storybook-forest family adventure portrait",
      scene:
        "an enchanted forest path with oversized friendly trees, moss, wildflowers, warm sunbeams, rounded roots and cozy adventure wardrobe details",
      camera:
        "storybook illustration viewpoint with a gentle three-quarter path perspective, readable faces and clear character silhouettes",
      composition:
        "curving forest path leading through the frame, friendly tree shapes creating a natural arch, open light around the selected group",
      lighting:
        "warm magical sunlight through leaves, soft golden rim highlights, luminous green bounce and cheerful color separation",
      style:
        "polished illustrated-photo hybrid with gouache texture, moss green, bark brown, butter yellow, wildflower color and warm paper tones, family-safe adventure charm",
      safety:
        "original forest adventure only, no movie or book character cues, no recognizable costumes, no battle props, no dark ritual symbols, no logos, no text, no watermark",
    },
  },
  {
    id: "y3k-chrome-family-future",
    name: "Y3K Chrome Family Future",
    blurb:
      "A soft optimistic future portrait with chrome accessories, pearly white studio shapes, and gentle holographic highlights.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-y3k-chrome-family-future.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 soft futuristic studio family portrait",
      scene:
        "a pearly white near-future studio with rounded modern shapes, chrome and silver accessories, soft reflective surfaces and gentle holographic highlights",
      camera:
        "digital medium-format studio camera with a 55mm lens, clean eye-level editorial framing with crisp faces and glossy environmental depth",
      composition:
        "optimistic studio grouping with rounded architecture, balanced chrome accents, clean negative space and uncluttered sightlines",
      lighting:
        "large pearly softboxes, subtle holographic rim highlights, controlled chrome reflections and smooth flattering face fill",
      style:
        "soft Y3K-inspired future photography, silver, pearl white, pale blue, lavender, soft chrome and clean glass palette, modest styling and print-ready polish",
      safety:
        "optimistic future styling only, no dystopian setting, no battle armor, no body distortion, no battle props, no brand logos, no text, no watermark",
    },
  },
  {
    id: "polka-dot-porch-party",
    name: "Polka Dot Porch Party",
    blurb:
      "A cheerful porch-party card with polka-dot details, bows, ribbons, pastel flowers, cake-table charm, and clean greeting space.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-polka-dot-porch-party.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 3:2 cheerful porch-party greeting-card family portrait",
      scene:
        "a bright front porch or backyard cake-table setup with polka-dot fabric details, bows, ribbons, pastel flowers, simple dessert stands and clean white greeting space",
      camera:
        "polished lifestyle-card camera perspective with relaxed eye-level framing, readable faces and soft party details around the edges",
      composition:
        "print-friendly card layout with pale wall or sky reserved for supplied greeting text, party table details kept secondary",
      lighting:
        "fresh open-shade summer daylight, bright catchlights, soft porch bounce and gentle pastel highlight detail",
      style:
        "cheerful summer card photography, white, blush pink, sky blue, butter yellow, mint and clean red accents, polished family keepsake finish",
      safety:
        "generic party styling only, no branded packaging, no readable labels, no logos, no celebrity likeness, no watermark",
    },
  },
  {
    id: "back-to-school-storybook-morning",
    name: "Back-to-School Storybook Morning",
    blurb:
      "Warm first-day nostalgia on porch steps with blank card props, backpack details, soft morning light, and proud candid smiles.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-back-to-school-storybook-morning.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 warm back-to-school lifestyle family photograph",
      scene:
        "a cozy porch, front steps or generic school-step setting with blank chalkboard-style card props, simple backpacks, tidy entry details and end-of-summer greenery",
      camera:
        "documentary lifestyle camera with a 45mm lens, eye-level environmental portrait framing, readable faces with porch and step details held in gentle background bokeh",
      composition:
        "gentle hand-holding and shoulder-to-shoulder spacing, blank prop areas kept secondary, no readable cards, signs or school identifiers",
      lighting:
        "soft golden morning light from one side, warm porch bounce, bright catchlights, gentle late-summer haze and clean skin detail",
      style:
        "storybook lifestyle photography, denim blue, backpack canvas, warm cream, leaf green and pencil-yellow accents, subtle film grain, print-ready keepsake finish",
      safety:
        "generic school-morning scene only, no real school names, no readable writing, no logos, no brands, no team marks, no franchise characters, no watermark",
    },
  },
  {
    id: "tiny-boo-crew",
    name: "Tiny Boo Crew",
    blurb:
      "A cute non-scary seasonal portrait with pastel pumpkins, friendly sheet-ghost decor, cozy layers, and soft candy color.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-tiny-boo-crew.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 cute non-scary seasonal family photograph",
      scene:
        "a cozy porch or bright studio with pastel pumpkins, smiling carved-pumpkin decor, simple friendly sheet-ghost decorations, soft candy-color props and warm home texture",
      camera:
        "digital medium-format camera with a 50mm lens, clean lifestyle portrait perspective, decorations framing the group without crowding faces",
      composition:
        "soft seated-and-standing portrait arrangement with cheerful decor around the edges, uncluttered face sightlines and stable print margins",
      lighting:
        "large soft window light mixed with warm porch glow, pastel highlight rolloff, bright catchlights and gentle shadow detail",
      style:
        "cozy cute seasonal photography, pale orange, lavender, cream, peach, soft black and candy-pink accents, matching sweaters or pajamas, polished keepsake finish",
      safety:
        "cute and non-scary only, gentle decor, no startling tone, no fright-character styling, no licensed masks, no occult seriousness, no logos, no text, no watermark",
    },
  },
  {
    id: "vintage-pumpkin-patch-postcard",
    name: "Vintage Pumpkin Patch Postcard",
    blurb:
      "A nostalgic pumpkin-patch keepsake with early-postcard charm, muted orange, cream paper, sepia warmth, and gentle fall texture.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-vintage-pumpkin-patch-postcard.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 vintage hand-tinted pumpkin-patch postcard family portrait",
      scene:
        "a nostalgic pumpkin patch with painted-vine details, cream paper borders, decorative seasonal cutout motifs, harvest textures and an early-postcard studio-backdrop feeling",
      camera:
        "antique portrait-camera perspective with a normal lens, straight-on keepsake framing, readable faces inside a balanced postcard layout",
      composition:
        "centered portrait grouping within a blank decorative border, pumpkins and vines kept secondary, no readable slogans or postcard lettering",
      lighting:
        "soft amber studio daylight, gentle sepia falloff, creamy highlights and low-contrast shadows like an aged hand-tinted print",
      style:
        "early-1900s postcard-inspired finish, muted pumpkin orange, cream, sepia, faded sage and warm brown palette, subtle paper texture, hand-painted edge details",
      safety:
        "original vintage harvest scene, no readable slogans, no occult seriousness, no scary haunted-house mood, no copyrighted characters, no logos, no watermark",
    },
  },
  {
    id: "editorial-jewel-tone-fall-portrait",
    name: "Editorial Jewel-Tone Fall Portrait",
    blurb:
      "A refined fall magazine portrait with burgundy, royal purple, butter yellow, peach, turquoise accents, layered knits, and softened tailoring.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-editorial-jewel-tone-fall-portrait.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 refined jewel-tone fall editorial family portrait",
      scene:
        "a warm studio, townhouse stoop or city-park fall setting with rich fabric texture, clean background depth, seasonal leaves and understated editorial polish",
      camera:
        "digital medium-format portrait camera with an 80mm lens, vertical magazine framing, crisp faces with elegant environmental compression",
      composition:
        "clean magazine-cover geometry with staggered shoulder lines, refined negative space, visible hands and no crowded fashion staging",
      lighting:
        "large diffused key light with warm fall bounce, subtle rim on knitwear and tailoring, polished catchlights and controlled contrast",
      style:
        "luxury fall editorial photography, burgundy, royal purple, butter yellow, juicy peach, turquoise and electric-blue accents balanced with warm neutrals, natural skin texture, print-ready finish",
      safety:
        "original editorial styling only, no brand or runway references, no celebrity likeness, no revealing wardrobe cues, no logos, no readable text, no watermark",
    },
  },
  {
    id: "dino-explorer-family-adventure",
    name: "Dino Explorer Family Adventure",
    blurb:
      "A friendly discovery portrait with museum fossils, oversized ferns, canvas layers, explorer hats, and prehistoric wonder without danger.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-dino-explorer-family-adventure.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 family-friendly dino explorer adventure photograph",
      scene:
        "a natural-history museum hall or lush prehistoric-inspired set with fossil props, oversized ferns, rock texture, canvas explorer accessories and friendly distant silhouette decor",
      camera:
        "adventure-lifestyle camera with a 35mm lens, low eye-level environmental portrait perspective, faces readable with discovery-set depth behind",
      composition:
        "balanced expedition portrait with fossil props and ferns framing the edges, clear subject separation, no chase scene or threat geometry",
      lighting:
        "warm museum skylight mixed with green fern bounce, amber rim highlights, soft atmospheric depth and clean readable faces",
      style:
        "polished adventure lifestyle photography, khaki, moss green, amber, slate, cream and warm leather accents, realistic set texture, print-ready wonder",
      safety:
        "original prehistoric-inspired discovery scene only, no franchise names, no named characters, no theme-park marks, no danger, no chase scene, no logos, no readable text, no watermark",
    },
  },
  {
    id: "golden-late-summer-beach-legacy",
    name: "Golden Late-Summer Beach Legacy",
    blurb:
      "A fine-art beach portrait with glowing horizon light, windswept fabrics, soft neutrals, warm greens, earth tones, and legacy calm.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-golden-late-summer-beach-legacy.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 fine-art late-summer beach family photograph",
      scene:
        "a quiet sunrise or sunset shoreline with wet sand glow, dune grass, calm horizon, windswept fabric texture, soft neutral layers and warm late-summer atmosphere",
      camera:
        "Contax 645 medium format with an 80mm lens, elegant eye-level environmental portrait framing, horizon clean and low with refined negative space",
      composition:
        "relaxed hand-holding and generational-feeling spacing only from the selected roster, clean horizon line, modest wardrobe movement and gallery-print margins",
      lighting:
        "low golden sun near the horizon, soft water-bounced fill, luminous rim light on hair and fabric, gentle haze with crisp facial detail",
      style:
        "fine-art beach portrait photography, soft neutrals, warm greens, earth tones, pale gold and sea-glass accents, natural film grain, luxury print finish",
      safety:
        "modest shoreline styling, no swimwear-forward posing, no revealing wardrobe, no added ceremonial props, no brands, no logos, no readable text, no watermark",
    },
  },
  {
    id: "family-resemblance-portrait",
    name: "Family Resemblance Portrait",
    blurb:
      "A clean monochrome studio portrait emphasizing generational resemblance, aligned front-facing warmth, and timeless print polish.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-family-resemblance-portrait.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 clean monochrome studio family portrait",
      scene:
        "a minimal soft neutral studio backdrop with subtle tonal depth, no props competing with faces and a refined print-ready portrait setting",
      camera:
        "digital medium-format portrait camera with an 80mm lens, straight-on eye-level framing, crisp facial detail and gentle compression",
      composition:
        "aligned front-facing composition with calm side-by-side symmetry, subtle half-light resemblance motif, clear individual face separation and natural spacing",
      lighting:
        "large flattering softbox front light with gentle side falloff, smooth catchlights, soft neutral fill and no harsh contrast",
      style:
        "black-and-white or soft neutral monochrome fine-art portraiture, smooth midtone contrast, subtle natural grain, emotionally warm gallery print finish",
      safety:
        "preserve each selected person's distinct identity, no merged faces, no malformed hybrid features, no uncanny distortions, no public-figure resemblance, no logos, no text, no watermark",
    },
  },
  {
    id: "vintage-family-heirloom",
    name: "Vintage Family Heirloom",
    blurb:
      "An archival family keepsake with sepia warmth, classic clothing silhouettes, gentle film grain, and proud studio formality.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-vintage-family-heirloom.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 archival vintage family heirloom portrait",
      scene:
        "a classic portrait studio with a warm painted backdrop, restrained period-inspired clothing silhouettes, subtle old-photo paper texture and keepsake formality",
      camera:
        "large-format portrait camera perspective with a normal lens, straight-on dignified framing, readable faces and gentle historical studio depth",
      composition:
        "centered keepsake arrangement with balanced seated-and-standing levels, clean hands, proud posture and uncluttered archival margins",
      lighting:
        "soft broad studio key light with gentle falloff, creamy highlights, low-contrast shadows and flattering face detail",
      style:
        "sepia or warm black-and-white archival print finish, gentle film grain, tactile paper texture, classic portrait retouch and proud family keepsake mood",
      safety:
        "original vintage styling only, no ancestry claims, no real historical document cues, no celebrity-source references, no deceptive person-specific history, no logos, no readable text, no watermark",
    },
  },
  {
    id: "cozy-autumn-moodboard",
    name: "Cozy Autumn Moodboard",
    blurb:
      "A single warm domestic fall portrait with knitwear, blankets, mugs, candles, books, golden window light, and cinnamon-amber comfort.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-cozy-autumn-moodboard.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 warm domestic autumn family photograph",
      scene:
        "a calm living room or reading nook with knit blankets, ceramic mugs, candles, stacked books, tasteful leaves, soft home texture and golden window light",
      camera:
        "digital medium-format lifestyle camera with a 50mm lens, relaxed eye-level interior portrait framing with readable faces and warm environmental depth",
      composition:
        "single cohesive scene with layered cozy props kept secondary, uncluttered sightlines, natural shoulder-to-shoulder spacing and family-card balance",
      lighting:
        "golden window light from one side, amber room bounce, subtle candle glow, soft catchlights and gentle falloff across textiles",
      style:
        "premium cozy lifestyle photography, cinnamon, amber, cream, walnut, muted leaf orange and soft neutral palette, tactile knits, subtle film grain, print-ready warmth",
      safety:
        "wholesome home styling only, no social-media collage layout, no alcohol cues, no brand labels, no readable book titles, no logos, no watermark",
    },
  },
  {
    id: "pumpkin-patch-farm-adventure",
    name: "Pumpkin Patch Farm Adventure",
    blurb:
      "A playful but calm pumpkin-patch portrait with hay bales, cute harvest props, soft orange sunset, and family-card charm.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-pumpkin-patch-farm-adventure.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 pumpkin patch farm family photograph",
      scene:
        "an outdoor pumpkin patch and farm path with hay bales, harvest crates, simple seasonal props, open rows, soft grasses and a warm sunset sky",
      camera:
        "lifestyle portrait camera with a 45mm lens, low eye-level environmental framing, readable faces and gentle harvest depth behind",
      composition:
        "calm family-card arrangement with pumpkins and hay framing the lower edges, open print margins, clean face sightlines and relaxed spacing",
      lighting:
        "soft orange sunset backlight, warm hay bounce, gentle face fill, glowing rim highlights and balanced shadow detail",
      style:
        "polished harvest lifestyle photography, pumpkin orange, golden hay, denim blue, cream, leaf green and warm brown palette, print-ready seasonal charm",
      safety:
        "original harvest setting only, no animated farm franchise cues, no scary monster elements, no violent Halloween elements, no sharp props, no logos, no readable signs, no watermark",
    },
  },
  {
    id: "jewel-tone-fall-studio",
    name: "Jewel-Tone Fall Studio",
    blurb:
      "A polished fall studio portrait with burgundy, royal purple, cobalt blue, butter yellow, juicy peach, and turquoise accents.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-jewel-tone-fall-studio.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 polished jewel-tone fall studio family portrait",
      scene:
        "a refined portrait studio with seamless backdrop depth, rich fabric texture, subtle seasonal leaf accents and a high-end seasonal card look",
      camera:
        "digital medium-format portrait camera with an 80mm lens, vertical studio framing, crisp faces and elegant background compression",
      composition:
        "approachable editorial arrangement with staggered shoulder lines, clean negative space, visible hands and balanced card-ready geometry",
      lighting:
        "large diffused studio key light, controlled rim highlights on fabric texture, polished catchlights and flattering warm face fill",
      style:
        "Fall 2026 jewel-tone studio photography, burgundy, royal purple, electric cobalt blue, butter yellow, juicy peach and turquoise accents balanced with warm neutrals, natural skin texture, print-ready finish",
      safety:
        "original seasonal studio styling only, no brand or designer names, no logo-like styling, no celebrity likeness, no revealing wardrobe cues, no readable text, no watermark",
    },
  },
  {
    id: "whimsical-witchy-family-night",
    name: "Whimsical Witchy Family Night",
    blurb:
      "A gentle magical autumn night with moonlit garden glow, soft lanterns, velvet jewel tones, twinkling sparkles, and storybook warmth.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-whimsical-witchy-family-night.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 whimsical moonlit autumn family photograph",
      scene:
        "a moonlit garden or cozy porch with soft lanterns, velvet jewel-tone blankets, pumpkins, twinkling sparkles, leafy vines and friendly storybook night atmosphere",
      camera:
        "polished evening portrait camera with a 45mm lens, eye-level card-friendly framing, readable smiling faces and soft seasonal depth",
      composition:
        "gentle family-card arrangement with lanterns and sparkles framing the edges, open night-sky or porch negative space and calm subject separation",
      lighting:
        "soft blue moonlight mixed with warm lantern glow, flattering face fill, amber highlights, gentle sparkle bokeh and no harsh shadows",
      style:
        "playful storybook autumn-night photography, velvet burgundy, plum, cobalt, turquoise, pumpkin orange, amber and cream palette, magical but wholesome print-ready polish",
      safety:
        "gentle pretend-magic mood only, keep expressions friendly and age-appropriate, no occult realism, no sharp props, no named witch or movie cues, no revealing styling, no logos, no readable text, no watermark",
    },
  },

  // ─── Travel & Special Occasion ──────────────────────────────────────
  {
    id: "royal-family-portrait",
    name: "Royal Family Portrait",
    blurb: "Velvet, crowns, grand halls, and old-world ceremony. Your family styled like royalty.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-royal-family-portrait.png",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 formal editorial family portrait",
      camera:
        "Hasselblad medium format with an 80mm f/2.8 lens, refined editorial portrait perspective, crisp facial detail with gentle palace-background compression",
      lighting:
        "painterly window light from camera-left, soft Rembrandt side light, controlled warm highlights on gold and velvet, gentle fill on faces",
      style:
        "premium editorial portrait photography with old-world ceremonial styling, ruby velvet, navy, ivory and antique gold palette, polished gallery finish, no public-figure resemblance",
    },
  },
  {
    id: "disney-world",
    name: "Disney World",
    blurb:
      "A castle plaza, vacation outfits, snack sticks, fireworks haze. The family-trip photo everyone wanted.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-disney-world.png",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 cheerful vacation family photograph",
      camera:
        "Canon R5 with a 35mm f/1.8 lens, cheerful vacation portrait perspective, crisp faces with castle-plaza atmosphere layered behind",
      lighting:
        "warm late-afternoon sunshine, clean open shade on faces, sparkling highlights, cheerful high-energy vacation mood",
      style:
        "crisp commercial lifestyle photography, sky blue, coral, cream and garden-green palette, polished but natural, no character costumes",
    },
  },
  {
    id: "national-park",
    name: "National Park",
    blurb:
      "Granite cliffs, pine air, trail layers, and the everyone-made-it-to-the-viewpoint feeling.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-national-park.png",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 outdoor adventure family photograph",
      camera:
        "Nikon Z8 with a 35mm f/1.8 lens, flexible environmental portrait perspective, readable faces with sweeping trail, cliff and forest context",
      lighting:
        "early morning alpine light, clear air, warm rim light from camera-right, soft sky fill and gentle shadow detail",
      style:
        "premium outdoor family photography, pine green, granite gray, sky blue, warm tan and rust accents, natural color grade, no park logos",
    },
  },
  {
    id: "hawaii-vacation",
    name: "Hawaii Vacation",
    blurb:
      "Palms, lava rock, leis, sunset water, and the kind of family trip that deserves a frame.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-hawaii-vacation.png",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 destination family portrait photograph",
      camera:
        "Sony A1 with a 50mm f/1.4 lens, clean destination portrait perspective, readable faces with ocean, palm and sunset context",
      lighting:
        "warm sunset rim light, soft ocean-reflected fill, breezy open-air highlights, gentle haze near the horizon",
      style:
        "premium destination family photography, turquoise ocean, coral flowers, white linen, palm green and warm sand palette, respectful non-costume styling",
    },
  },
  {
    id: "cape-cod-summer",
    name: "Cape Cod Summer",
    blurb:
      "Cedar shingles, hydrangeas, dune grass, navy stripes. A soft New England family summer.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-cape-cod-summer.png",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 coastal editorial family photograph",
      camera:
        "Fuji GFX medium format with a 63mm f/2.8 lens, coastal editorial portrait perspective, readable faces with cottage, dune or ocean context",
      lighting:
        "soft late-summer morning light, airy sea-breeze fill, low contrast, gentle highlights on white linen and hydrangeas",
      style:
        "premium editorial coastal family photography, hydrangea blue, weathered gray cedar, white linen, navy, pale sand and sea-green palette, nostalgic but real",
    },
  },

  {
    id: "private-jet-family",
    name: "Private Jet Family",
    blurb:
      "Cream leather seats, glowing cabin windows, designer-travel polish. The family as a rich-but-warm private jet editorial.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/best-family-photo-prompts/private-jet-family.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 luxury editorial family photograph",
      scene:
        "inside a private jet cabin above the clouds, cream leather seating, polished wood trim, soft window glow, tasteful travel details and premium luggage without visible brand logos",
      camera:
        "medium-format camera with a 45mm lens, wide cabin portrait perspective, readable faces with aircraft interior context and elegant staggered seating",
      lighting:
        "soft daylight pouring through oval jet windows, warm cabin practicals, controlled fill across faces, glossy highlights on leather and wood",
      style:
        "luxury travel editorial photography, champagne, ivory, walnut, sky blue and gold palette, polished magazine finish, natural skin texture, no airline marks or logos",
    },
  },
  {
    id: "soccer-team-family",
    name: "Soccer Team Family",
    blurb:
      "A pre-game squad photo on the pitch. Matching jerseys, stadium lights, muddy boots, serious game faces.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/best-family-photo-prompts/soccer-team-family.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 professional sports team family photograph",
      scene:
        "on a soccer pitch moments before kickoff, stadium lights, green turf, subtle mist, matching blank jerseys, cleats, one classic soccer ball as a prop, no club crests or sponsors",
      camera:
        "sports photographer perspective with a 35mm lens, low eye-level squad-photo framing, strong horizontal lineup geometry with slight coach-poster drama",
      lighting:
        "bright stadium floodlights with crisp rim highlights, cool evening ambient fill, clean shadow separation on the turf",
      style:
        "realistic sports photography, saturated grass green, white kit accents, cinematic contrast, sharp faces, professional team-photo polish, no copyrighted logos",
    },
  },
  {
    id: "white-cyclorama-exaggerated-faces",
    name: "White Cyclorama Faces",
    blurb:
      "Clean white studio, fashion-campaign light, and a different exaggerated expression on every face.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/best-family-photo-prompts/white-cyclorama-exaggerated-faces.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 high-key studio family portrait",
      scene:
        "a seamless white cyclorama studio with clean floor curve, minimal props, fashion-campaign emptiness, playful exaggerated facial expressions and body language",
      camera:
        "digital medium-format camera with a 50mm lens, straight-on full-to-three-quarter body studio framing, graphic spacing and crisp subject separation",
      lighting:
        "large high-key softboxes, clean shadow control, glossy catchlights, bright white backdrop with subtle floor contact shadows",
      style:
        "premium studio campaign photography, bright white and soft neutral palette, crisp faces, playful expression-driven energy, polished commercial retouch without plastic skin",
    },
  },
  {
    id: "zero-gravity-family",
    name: "Zero Gravity Family",
    blurb:
      "Hair, socks, toys and snacks floating in a bright space-station portrait with Earth outside the window.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/best-family-photo-prompts/zero-gravity-family.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 cinematic zero-gravity family photograph",
      scene:
        "inside a bright space-station module, Earth visible through a round window, floating toys, snacks, socks and hair suspended naturally in microgravity, clean family-friendly sci-fi details",
      camera:
        "wide 28mm cinematic camera perspective, floating mid-room composition with readable faces and curved station architecture around the group",
      lighting:
        "soft cool daylight from the Earth-facing window, gentle white cabin fill, subtle blue rim light and clean highlights on metal surfaces",
      style:
        "believable near-future space photography, white, silver, sky-blue and soft orange palette, cinematic realism, no franchise suits, no space agency logos",
    },
  },
  {
    id: "western-wanted-family",
    name: "Western Wanted Family",
    blurb:
      "Sepia parchment, dusty outlaw poses, cowboy hats, saloon drama, and funny-serious wanted-poster faces.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/best-family-photo-prompts/western-wanted-family.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 vintage far-west wanted-poster family portrait",
      scene:
        "aged sepia parchment poster treatment, old saloon atmosphere, dust coats, cowboy hats, worn wood, playful outlaw styling, humorous serious expressions, weathered paper edges",
      camera:
        "front-facing portrait-poster composition with subtle vintage lens distortion, stacked poster hierarchy and space for decorative western typography-style ornaments without readable real text",
      lighting:
        "warm saloon-window side light, smoky amber fill, dramatic cheek shadows, antique studio falloff",
      style:
        "old western lithograph and sepia photo hybrid, brown parchment, black ink, faded cream and dusty amber palette, distressed print texture, no real weapons emphasized, no gore",
    },
  },
  {
    id: "fluffy-cloud-family",
    name: "Fluffy Cloud Family",
    blurb:
      "A dreamy portrait on a soft cloud at blue-pink sunrise, pastel glow, pajamas, robes, and sky magic.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/best-family-photo-prompts/fluffy-cloud-family.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 dreamy magical-realism family photograph",
      scene:
        "posing on a giant fluffy cloud high in the sky, blue and pink sunrise, soft pastel horizon, cozy pajamas and robes, gentle wind, peaceful whimsical atmosphere",
      camera:
        "cinematic portrait camera with a 50mm lens, slightly low floating perspective, airy negative space and readable faces against the sunrise sky",
      lighting:
        "pink sunrise rim light, soft blue skylight fill, glowing cloud bounce from below, gentle halation and pastel highlight bloom",
      style:
        "magical-realism photography, blush pink, sky blue, cream and warm gold palette, photoreal faces with dreamlike environment polish, no angel or religious iconography",
    },
  },
  {
    id: "cereal-box-family",
    name: "Cereal Box Family",
    blurb:
      "The family as the mascots on a giant colorful breakfast cereal box, glossy, loud, and supermarket-ready.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/best-family-photo-prompts/cereal-box-family.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 glossy breakfast-cereal box family illustration",
      scene:
        "a giant colorful cereal package design, oversized spoons, flying cereal rings, milk splash shapes, playful supermarket packaging energy, blank made-up branding areas with no readable real brand names",
      camera:
        "front-facing product-packaging composition, bold central mascot-style family pose, dynamic diagonal cereal motion and clean readable silhouette hierarchy",
      lighting:
        "bright commercial product lighting, glossy highlights, crisp shadows, high-energy color pop",
      style:
        "premium cartoon-packaging illustration, saturated rainbow breakfast colors, shiny box texture, playful mascot charm, clean vector-like edges mixed with polished 3D depth, no real cereal logos",
    },
  },

  // ─── Stylized ───────────────────────────────────────────────────────
  {
    id: "pixar-family",
    name: "Pixar Family",
    blurb: "Rendered like a Pixar short. Soft stylized features, but still you.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-pixar.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 Pixar-quality 3D animated hero frame",
      camera:
        "cinematic wide-screen hero composition, virtual 35mm-equivalent lens at f/2.0 with shallow depth of field, rule-of-thirds with the family slightly left-of-center",
      lighting:
        "volumetric warm key with soft bounce, rim light separating subjects from background, subsurface scattering on skin, gentle dust motes in light beams",
      style:
        "Pixar RenderMan physically-based render, subsurface-scattered stylized skin, warm cinematic color grade, Pixar-short polish, no CG plastic-look",
    },
  },
  {
    id: "manga-family",
    name: "Manga / Anime",
    blurb: "Hand-drawn lines, cel-shaded color. A quiet Studio Ghibli family moment.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-manga.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 hand-drawn anime illustration",
      camera:
        "wide painterly framing with the family on the right third and the landscape opening to the left, slightly low horizon",
      lighting:
        "warm afternoon sun from camera-right, painted sky highlights, soft cel-shaded shadows on faces and clothing",
      style:
        "Studio Ghibli traditional cel-animation look, hand-painted watercolor backgrounds, clean ink linework, gentle pastel-warm palette, Miyazaki atmosphere",
    },
  },
  {
    id: "superhero-family",
    name: "Superhero Family",
    blurb:
      "Costumes, capes, the whole family on a rooftop at golden hour. Everyone gets a hero moment.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-superhero.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 blockbuster superhero movie promotional still",
      camera:
        "Arri Alexa LF with a 35mm anamorphic lens, slightly low heroic angle, wide composition with the family centered against the skyline",
      lighting:
        "strong warm golden-hour rim from behind camera-right, cinematic practical haze, dramatic lens flare, cool bounce fill from the urban shade",
      style:
        "photoreal Marvel-Studios cinematography aesthetic, anamorphic lens character (oval bokeh, horizontal flares), high-contrast cinematic color grade, costumes in rich saturated color",
    },
  },
  {
    id: "saturday-morning",
    name: "Saturday Morning Cartoon",
    blurb: "A hand-drawn 90s cartoon frame. Bright primary colors, cheerful chaos.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-cartoon.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 1990s Saturday-morning hand-drawn cartoon cel",
      camera:
        "flat head-on cartoon framing with a slight tilt-down, characters occupying the full width, broad cartoon proportions",
      lighting:
        "even flat cel-animation lighting with simple cast shadows, no rendered gradients, clear daylight from a window",
      style:
        "1990s hand-drawn cel animation on paint-textured backgrounds, bold black ink outlines, flat bright primary palette (red, yellow, blue), cheerful broadcast-TV color character",
    },
  },
  {
    id: "ghibli-countryside",
    name: "Ghibli Countryside",
    blurb:
      "Studio-Ghibli warmth. Rolling meadows, watercolor skies, a quiet afternoon in the wind.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-ghibli-countryside.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 Studio-Ghibli-style hand-painted illustration",
      camera:
        "wide painterly composition with a low horizon placing the sky on the upper two thirds, family centered on a rise",
      lighting:
        "warm nostalgic afternoon sun, soft painted highlights in the grass, gentle cel-shaded shadows",
      style:
        "Studio Ghibli traditional animation aesthetic, hand-drawn ink linework, painterly watercolor washes, Miyazaki color harmony of warm greens, cream and sky-blue",
    },
  },
  {
    id: "renaissance-oil",
    name: "Renaissance Oil",
    blurb: "The family as a Dutch-master painting. Deep umbers, candlelight, stillness.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-renaissance-oil.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 Dutch-Golden-Age style oil painting on canvas",
      camera:
        "classical triangular composition, slightly low eye-level, three-quarter portrait framing with a tabletop still-life in the lower third",
      lighting:
        "single warm candlelight from camera-left in Rembrandt angle, deep controlled falloff, chiaroscuro on faces, specular highlight on fabric and skin",
      style:
        "visible oil-on-canvas brushwork with subtle impasto on highlights, Vermeer-and-Rembrandt palette of deep umber, ochre and muted teal, canvas grain texture, museum-print finish",
    },
  },
  {
    id: "yellow-cartoon",
    name: "Simpson",
    blurb:
      "Springfield-style cartoon. Bright primary colors, four-finger hands, affectionate chaos.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-yellow-cartoon.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 1990s Springfield-style prime-time animated cel",
      camera:
        "flat head-on broadcast composition, family filling the frame horizontally, slight downward tilt",
      lighting:
        "flat even cel-animation lighting with single drop-shadow per character, no gradients",
      style:
        "late-90s prime-time TV cel animation, bold black ink outlines, flat bright primary colors (yellow skin, red/blue/green wardrobe), four-finger hands, broadcast-NTSC color character",
    },
  },
  {
    id: "lego-family",
    name: "Lego",
    blurb:
      "The family rebuilt in plastic bricks. Glossy cylinder hair, C-shaped hands, tiny smiles.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-lego-family.jpg",
    aspectRatio: "1:1",
    supportsPets: true,
    spec: {
      assetType: "A 1:1 photoreal CGI render of plastic toy-brick minifigures",
      camera:
        "macro product photography framing, 100mm macro lens at f/4, low eye-level matching the minifigure scale, square composition centered on the family",
      lighting:
        "warm cinematic studio key from camera-right, soft silver bounce fill, gentle rim light catching the plastic gloss, soft ground shadow",
      style:
        "physically-based CGI render with accurate glossy ABS plastic material, micro-scratches and fingerprint hints on the bricks, shallow depth of field, photoreal product-photography polish",
    },
  },
  {
    id: "watercolor-storybook",
    name: "Watercolor Storybook",
    blurb: "A children's-book illustration of the family. Soft washes, hand-lettered warmth.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-watercolor-storybook.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 hand-painted watercolor children's storybook illustration",
      scene:
        "a hand-painted watercolor storybook setting with warm paper texture, garden path, cozy cottage and soft botanical washes",
      camera:
        "gentle low-angle storybook framing, family left-of-center, path and cottage drawing the eye to the background",
      lighting:
        "soft warm dusk glow from the lanterns, cool-violet sky washes, delicate highlights on petals and faces",
      style:
        "traditional watercolor on cold-press paper, delicate ink linework, visible paper grain, Beatrix-Potter-meets-Oliver-Jeffers sensibility, warm nostalgic palette",
    },
  },

  {
    id: "spirited-away",
    name: "Spirited Away",
    blurb:
      "A bridge in a lantern-lit bath-house town. Steam rising, paper lanterns warm, wonder gathered around the family.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-spirited-away.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 hand-painted Studio-Ghibli illustration in the Spirited-Away tradition",
      camera:
        "wide painterly composition with the family centered on the bridge, low horizon placing the bath-house buildings in the upper third",
      lighting:
        "warm crimson lantern glow keying faces from the side, cool indigo dusk fill from the sky, magical-hour ambient softness",
      style:
        "Hayao Miyazaki / Studio Ghibli hand-painted backgrounds, watercolor washes, ink linework, Spirited-Away signature palette of crimson, indigo, warm cream and gold lantern light",
    },
  },
  {
    id: "south-park",
    name: "South Park",
    blurb:
      "Construction-paper cutouts on a snowy mountain street. Tiny ovoid bodies, big circle eyes, deadpan smiles.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-south-park.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 South-Park-style construction-paper cutout animation cel",
      camera:
        "flat dead-on cartoon framing, characters lined up like a TV episode title card, broad horizontal composition",
      lighting:
        "flat even cartoon lighting, no rendered shadows, bright clear daylight against the snow",
      style:
        "Matt-Stone-and-Trey-Parker construction-paper cutout aesthetic, visible paper textures and rough scissor edges, basic black ink outlines, bright primary palette against pale snow, classic South-Park finish",
    },
  },
  {
    id: "the-sims",
    name: "The Sims",
    blurb:
      "Plumbobs floating overhead, Sim faces mid-animation, a perfectly built living room. The whole family — but in The Sims 4.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-the-sims.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 in-game render in the style of The Sims 4",
      camera:
        "three-quarter overhead Sims gameplay camera angle, slight isometric perspective, wide framing covering the living-room set",
      lighting:
        "even cinematic Sims rendering, soft directional fill, gentle ambient occlusion, no harsh shadows",
      style:
        "EA Maxis The Sims 4 renderer aesthetic, slightly stylized PBR materials, signature green diamond plumbob, characteristic Sim face proportions and skin shaders, glossy Maxis-stamped finish",
    },
  },
  {
    id: "norman-rockwell",
    name: "Norman Rockwell",
    blurb:
      "A Saturday Evening Post cover. Wholesome, warm, a little idealized — the family as a painted Americana scene.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-norman-rockwell.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 Saturday-Evening-Post cover illustration in oil",
      camera:
        "classical painterly composition, slight low eye-level, three-quarter narrative framing with a foreground prop tying the eye to the family",
      lighting:
        "warm tungsten interior key with Rembrandt soft falloff, signature Rockwell golden glow on faces, gentle controlled chiaroscuro",
      style:
        "Norman-Rockwell oil-on-canvas illustration, visible loose brushwork, warm cream-russet-and-Prussian-blue palette, Saturday-Evening-Post cover finish, slight canvas grain texture",
    },
  },
  {
    id: "minecraft",
    name: "Minecraft",
    blurb:
      "The whole family in voxel form. Blocky arms, pixel-grid faces, a creeper peeking from behind a tree.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-minecraft.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 in-game render in the style of Minecraft",
      camera:
        "wide third-person Minecraft gameplay camera, slight low angle from the grass, subjects centered with the village stretching behind",
      lighting:
        "even Minecraft daylight with the signature soft directional sun-shading on each block face, warm grass-bounce fill, no smooth gradients",
      style:
        "official Minecraft voxel aesthetic, every surface built from 16×16-pixel block textures, pixel-perfect edges, no anti-aliasing on textures, bright saturated overworld palette of grass-green, oak-brown, sky-blue and sandstone-tan",
    },
  },
  {
    id: "aardman-claymation",
    name: "Aardman Claymation",
    blurb:
      "Wallace-and-Gromit warmth. Plasticine families with thumbprint texture, oversized grins, a kettle on the stove.",
    category: "stylized",
    provider: "nanobanana",
    coverImage: "/samples/theme-aardman.jpg",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 stop-motion claymation frame in the Aardman tradition",
      camera:
        "slight hand-held wobble characteristic of stop-motion, cinematic 35mm-equivalent lens, eye-level chest-up framing",
      lighting:
        "warm tungsten interior key from a hanging pendant lamp, gentle north-facing window fill, soft sculpted clay shadows",
      style:
        "Aardman-Animations (Wallace-&-Gromit, Chicken-Run) plasticine claymation, visible fingerprints in clay, hand-built miniature aesthetic, English-cozy palette of brick red, mustard, sage and warm cream",
    },
  },

  // ─── Halloween ──────────────────────────────────────────────────────
  {
    id: "halloween-night-95",
    name: "Halloween Night '95",
    blurb:
      "Direct-flash film, homemade costumes, porch lights, plastic pumpkin buckets, and nostalgic suburban Halloween charm.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-halloween-night-95.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 candid 1990s direct-flash family photograph",
      scene:
        "a suburban front porch on Halloween night in 1995, homemade costumes, glowing porch lamps, carved pumpkins, plastic pumpkin candy buckets, fallen leaves and simple period-appropriate decorations",
      camera:
        "compact 35mm point-and-shoot camera at family eye level, close environmental group framing, direct on-camera flash, spontaneous posture and slightly imperfect snapshot timing",
      composition:
        "the selected family fills the frame as the clear subject, with readable faces, full costume details and enough porch context to establish the night",
      lighting:
        "hard direct flash on faces and costumes, warm tungsten porch lights behind, deep blue-black evening shadows and authentic 1995 color print character with clear natural eyes and unobstructed faces",
      style:
        "authentic mid-1990s consumer color film, modest grain, warm color cast, slight corner falloff, honest skin texture and nostalgic family-album charm",
      safety:
        "friendly homemade costumes only, no franchise characters, no logos, no frightening masks covering faces, no sharp props, no readable labels, no watermark",
    },
  },
  {
    id: "haunted-family-manor",
    name: "Haunted Family Manor",
    blurb:
      "An elegant gothic family portrait with candlelight, ancestral paintings, deep burgundy, and frame-worthy mystery.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-haunted-family-manor.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 elegant gothic editorial family portrait",
      scene:
        "a grand old manor drawing room with dark carved wood, tall candles, velvet curtains, faded ancestral paintings, a stone fireplace and restrained autumn branches",
      camera:
        "medium-format portrait camera with an 80mm lens, formal vertical group composition, subjects arranged at different heights with every face clear and dignified",
      composition:
        "the selected family dominates the portrait in a balanced heirloom arrangement, framed by paintings and candlelight without being lost in the room",
      lighting:
        "sculpted candlelight and soft window-blue fill, warm highlights on faces, deep burgundy shadows and gentle chiaroscuro with visible eye detail",
      style:
        "luxury gothic fashion editorial, black, oxblood, antique gold and parchment palette, velvet and lace texture, timeless fine-art print finish",
      safety:
        "mysterious but family-friendly, no distress, no graphic imagery, no threatening figures, no occult symbols, no covered faces, no logos, no watermark",
    },
  },
  {
    id: "trick-or-treat-chaos",
    name: "Trick-or-Treat Chaos",
    blurb:
      "Running feet, candy spills, slipping masks, and parents close behind in a joyful blue-hour Halloween documentary frame.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-trick-or-treat-chaos.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    spec: {
      assetType: "A 3:2 documentary-style Halloween family action photograph",
      scene:
        "a lively residential sidewalk at blue hour during trick-or-treating, porch lights glowing, candy tumbling from a bucket, costume pieces shifting, dry leaves underfoot and family members moving together between houses",
      camera:
        "full-frame documentary camera with a 28mm lens, low moving perspective close to the action, layered family motion with the nearest faces kept recognizable",
      composition:
        "the selected family remains the clear story across the frame, with dynamic diagonals, visible hands and feet, natural separation and no unrelated crowd taking focus",
      lighting:
        "cool blue-hour ambient light, warm porch practicals, gentle bounced flash on faces and lively candid energy with crisp sharp faces and playful autumn leaves or confetti in the air",
      style:
        "honest family photojournalism, cinematic but unposed, navy, amber, pumpkin orange and leaf-brown palette, tactile costumes and natural expressions",
      safety:
        "joyful supervised neighborhood action, no traffic danger, no falls, no frightening face coverings, no branded costumes, no logos, no watermark",
    },
  },
  {
    id: "vintage-costume-studio",
    name: "Vintage Costume Studio",
    blurb:
      "A 1920s-to-1950s Halloween studio portrait with a paper moon, black-cat cutouts, painted scenery, and gentle film wear.",
    category: "photoreal",
    provider: "nanobanana",
    coverImage: "/samples/theme-vintage-costume-studio.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    spec: {
      assetType: "A 2:3 vintage Halloween studio family photograph",
      scene:
        "a theatrical early-to-mid-20th-century portrait studio with a hand-painted midnight backdrop, large crescent paper moon, flat black-cat cutouts, paper stars, small pumpkins and simple handmade costumes",
      camera:
        "large-format studio camera with a normal portrait lens, formal front-facing vertical group arrangement, deliberate still posture and clear uncovered faces",
      composition:
        "the selected family fills the frame in a classic card-portrait arrangement, with the paper moon and painted scenery supporting rather than replacing the people",
      lighting:
        "single broad tungsten studio key, soft painted shadows, gentle face fill and restrained edge falloff like an old portrait studio print",
      style:
        "1920s-to-1950s Halloween-card aesthetic, hand-tinted charcoal-black, faded orange, cream and moon-yellow palette, subtle silver-gelatin grain, paper texture and light print wear",
      safety:
        "charming historical costume styling, no frightening expressions, no sharp props, no real-world political symbols, no logos, no readable text, no watermark",
    },
  },

  // ─── Cards / Occasions ──────────────────────────────────────────────
  {
    id: "card-christmas",
    name: "Holiday Card — Christmas",
    blurb: "A card-ready portrait with a thoughtful serif greeting laid into the image.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-christmas-photo.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 holiday-card family portrait",
      camera:
        "Leica M10 with 50mm Summilux f/1.4, eye-level framing, subjects on the right two-thirds with deliberate negative space on the left for a greeting",
      lighting:
        "cool blue-hour exterior snow light + warm interior spill through the open doorway and wreath lights, subtle amber rim on hair",
      style:
        "Kodak Portra 400, classic holiday palette (forest green, cranberry, cream), gentle film grain, elegant editorial-card finish",
    },
  },
  {
    id: "card-christmas-matching-pajamas",
    name: "Matching Pajamas Christmas Card",
    blurb:
      "A cozy Christmas-morning card with matching plaid pajamas, a glowing tree, and room for your greeting.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-christmas-matching-pajamas.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 cozy Christmas-morning pajama card family portrait",
      scene:
        "a warm living room on Christmas morning with a softly lit evergreen tree, gifts wrapped in plain paper and ribbon, a knit throw on the rug, mugs of cocoa and matching red-and-green plaid pajamas",
      camera:
        "full-frame camera with a 35mm lens at seated eye level, vertical card framing with readable faces and the tree softly defocused in background bokeh behind",
      composition:
        "relaxed floor-level grouping on the rug with the tree glow on one side and a calm area of wall or window above reserved for supplied greeting text",
      lighting:
        "warm tree-light bokeh mixed with soft morning window light, gentle golden fill on faces and cozy low-contrast shadows",
      style:
        "candid lifestyle holiday photography, cranberry red, evergreen, cream and warm wood palette, soft film grain, cheerful keepsake finish",
      safety:
        "modest cozy sleepwear only, plain unbranded gift wrap, no readable labels, no logos, no readable text except supplied greeting text, no watermark",
    },
  },
  {
    id: "card-christmas-tree-farm",
    name: "Tree Farm Christmas Card",
    blurb:
      "A crisp outdoor card among rows of evergreens, with plaid scarves, a fresh-cut tree, and snowy daylight.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-christmas-tree-farm.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 Christmas tree-farm card family portrait",
      scene:
        "a snowy Christmas tree farm with long rows of evergreens, a fresh-cut tree resting on a wooden sled, a rustic split-rail fence, plaid scarves, wool coats and knit hats",
      camera:
        "medium-format camera with a 55mm lens, eye-level vertical framing, evergreen rows receding softly behind the group",
      composition:
        "group anchored in the lower two-thirds between converging tree rows, pale winter sky above held clear for supplied greeting text",
      lighting:
        "bright overcast snow light with gentle low-sun warmth, soft bounce fill from the snow, clean highlights and natural rosy skin tones",
      style:
        "fresh outdoor holiday photography, evergreen, snow white, tartan red and camel palette, crisp winter air, fine grain, classic card finish",
      safety:
        "no cutting tools in view, no vehicle branding, no farm signage, no logos, no readable text except supplied greeting text, no watermark",
    },
  },
  {
    id: "card-christmas-gingerbread-kitchen",
    name: "Gingerbread Kitchen Christmas Card",
    blurb:
      "A flour-dusted baking card with a gingerbread house, iced cookies, aprons, and warm kitchen light.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-christmas-gingerbread-kitchen.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 holiday-baking kitchen card family portrait",
      scene:
        "a warm home kitchen during holiday baking with a gingerbread house in progress, trays of iced cookies, a dusting of flour on a wooden counter, linen aprons, cinnamon sticks and evergreen sprigs",
      camera:
        "full-frame camera with a 40mm lens slightly above counter height, vertical card framing with faces clear above the baking details",
      composition:
        "group gathered behind the counter with the gingerbread house as a foreground anchor, calm cabinet or wall space above reserved for supplied greeting text",
      lighting:
        "soft window light with warm pendant-lamp glow, creamy highlights on icing, gentle shadows and inviting golden tones",
      style:
        "editorial home-baking photography, gingerbread brown, icing white, cranberry and sage palette, tactile flour and linen texture, cozy keepsake finish",
      safety:
        "no knives or sharp tools in view, no open flame, no food brand packaging, no readable labels, no logos, no readable text except supplied greeting text, no watermark",
    },
  },
  {
    id: "card-christmas-fireside-stockings",
    name: "Fireside Stockings Christmas Card",
    blurb:
      "A classic hearth card with a garlanded mantel, plain knit stockings, and soft firelight.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-christmas-fireside-stockings.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 classic fireside Christmas card family portrait",
      scene:
        "a classic living-room hearth with a painted mantel, thick evergreen garland, plain knit stockings without names, brass candlesticks, an armchair and a wool rug",
      camera:
        "medium-format portrait camera with a 65mm lens, eye-level vertical framing, mantel details softly behind the group",
      composition:
        "seated-and-standing grouping beside the hearth with the mantel line above the heads, quiet wall space over the mantel reserved for supplied greeting text",
      lighting:
        "warm firelight as a low glowing accent, soft lamp key on faces, amber highlights on the garland and gentle deep shadows",
      style:
        "timeless holiday portrait photography, deep green, ivory, burgundy and brass palette, rich wool and velvet texture, refined heirloom finish",
      safety:
        "fire kept safely behind a screen, plain stockings with no names or monograms, no logos, no readable text except supplied greeting text, no watermark",
    },
  },
  {
    id: "card-christmas-nordic-minimal",
    name: "Nordic Minimal Christmas Card",
    blurb:
      "A calm Scandinavian card with pale wood, paper stars, bare branches, and soft neutral knits.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-christmas-nordic-minimal.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 minimal Scandinavian Christmas card family portrait",
      scene:
        "a bright Scandinavian-style room with white walls, a pale wood floor, a small undecorated fir in a woven basket, hanging paper stars, bare winter branches in a ceramic vase, sheepskin and oatmeal knitwear",
      camera:
        "digital medium-format camera with a 50mm lens, straight-on vertical framing with generous clean space around the group",
      composition:
        "simple centered grouping low in the frame with broad uncluttered white wall above reserved for supplied greeting text, a few paper stars as quiet accents",
      lighting:
        "soft diffused north-window daylight, airy even fill, gentle shadows and luminous neutral skin tones",
      style:
        "minimal Nordic lifestyle photography, white, oatmeal, pale birch, soft grey and muted evergreen palette, matte finish, calm modern card look",
      safety:
        "no furniture brand cues, no logos, no readable text except supplied greeting text, no watermark",
    },
  },
  {
    id: "card-christmas-black-gold",
    name: "Black & Gold Christmas Card",
    blurb:
      "A dressed-up evening card with black velvet, gold ornaments, candle glow, and formal polish.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-christmas-black-gold.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 formal black-and-gold Christmas card family portrait",
      scene:
        "an elegant evening studio set with a deep charcoal backdrop, clusters of gold and champagne ornaments, tall taper candles in brass holders, black velvet drapery and formal evening wear",
      camera:
        "digital medium-format portrait camera with an 85mm lens, vertical formal framing with crisp faces and softly glowing ornaments",
      composition:
        "poised formal grouping in the lower two-thirds with dark open backdrop above reserved for supplied greeting text, gold accents framing the edges",
      lighting:
        "sculpted warm key light with soft fill, golden specular glints on ornaments, candle-glow accents and controlled deep shadows",
      style:
        "formal holiday editorial photography, black, gold, champagne and ivory palette, velvet and satin texture, luxurious polished print finish",
      safety:
        "no nightlife setting, no drinks, no luxury brand cues, no logos, no readable text except supplied greeting text, no watermark",
    },
  },
  {
    id: "card-christmas-vintage-postcard",
    name: "Vintage Christmas Postcard",
    blurb:
      "A nostalgic mid-century card with a tinsel tree, hand-tinted color, and soft paper texture.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-christmas-vintage-postcard.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 vintage mid-century Christmas postcard family portrait",
      scene:
        "a nostalgic mid-century living room with a tinsel-trimmed tree, glass baubles, a patterned armchair, parcels tied with string, wood paneling and period knitwear",
      camera:
        "vintage rangefinder look with a 45mm lens, eye-level vertical framing and gentle period softness",
      composition:
        "friendly posed grouping beside the tree with a cream paper-border area or plain wall reserved for supplied greeting text",
      lighting:
        "warm tungsten room light with a soft flash-bulb fill, glowing tree lights and mellow faded shadows",
      style:
        "hand-tinted vintage postcard photography, faded red, teal, mustard and cream palette, subtle halftone and paper grain, charming retro print finish",
      safety:
        "original period styling only, no vintage brand packaging, no celebrity likeness, no logos, no readable text except supplied greeting text, no watermark",
    },
  },
  {
    id: "card-christmas-market-lights",
    name: "Christmas Market Lights Card",
    blurb:
      "A twinkling evening card at a winter market, with string lights, wooden stalls, and warm mugs.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-christmas-market-lights.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 evening Christmas-market card family portrait",
      scene:
        "an outdoor winter market at dusk with wooden stalls, evergreen swags, strings of warm bulbs overhead, light snowfall, wool coats, scarves and steaming mugs of hot chocolate",
      camera:
        "full-frame camera with a 50mm f/1.4 lens, eye-level vertical framing with deep glowing bokeh behind the group",
      composition:
        "close standing grouping in the lower two-thirds with blurred string lights and blue-hour sky above reserved for supplied greeting text",
      lighting:
        "blue-hour ambient light with warm bulb glow on faces, soft golden bokeh, gentle rim light on hair and falling snow",
      style:
        "cinematic evening holiday photography, midnight blue, amber, evergreen and cranberry palette, shallow depth of field, festive glowing finish",
      safety:
        "hot chocolate only, no alcohol props, no stall signage, no brand logos, no logos, no readable text except supplied greeting text, no watermark",
    },
  },
  {
    id: "card-christmas-funny-sweaters",
    name: "Funny Sweaters Christmas Card",
    blurb:
      "A playful studio card with loud festive sweaters, tinsel, and big laughs on a bright backdrop.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-christmas-funny-sweaters.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 playful festive-sweater studio card family portrait",
      scene:
        "a bright seamless studio backdrop in holiday red with tinsel garlands, oversized paper snowflakes, and loud festive knit sweaters with pom-poms, reindeer shapes and zigzag patterns",
      camera:
        "digital medium-format camera with a 50mm lens, straight-on vertical framing with playful energy and sharp faces",
      composition:
        "bold centered grouping with exaggerated cheerful poses, clean bright backdrop above reserved for supplied greeting text",
      lighting:
        "bright even studio light with a crisp key, soft fill and a clean cheerful shadow on the backdrop",
      style:
        "playful pop holiday studio photography, saturated red, green, white and gold palette, chunky knit texture, glossy fun card finish",
      safety:
        "original sweater patterns only, no licensed characters, no slogans, no logos, no readable text except supplied greeting text, no watermark",
    },
  },
  {
    id: "card-christmas-beach",
    name: "Beach Christmas Card",
    blurb:
      "A sunny warm-weather card with bare feet in the sand, a light-wrapped palm, and breezy festive whites.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-christmas-beach.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 sunny beach Christmas card family portrait",
      scene:
        "a sunny tropical beach with pale sand and turquoise water, a small palm wrapped in warm fairy lights, a driftwood tree hung with shell ornaments, red-and-white accents on breezy linen clothing and bare feet",
      camera:
        "full-frame camera with a 35mm lens, eye-level vertical framing with the shoreline low behind the group",
      composition:
        "relaxed standing or seated grouping on the sand in the lower two-thirds, open bright sky above reserved for supplied greeting text",
      lighting:
        "warm late-afternoon sun with soft golden backlight, bright sand bounce fill and gentle sea-haze glow",
      style:
        "sunny coastal holiday photography, turquoise, sand, white, coral red and palm green palette, airy breezy texture, joyful vacation-card finish",
      safety:
        "modest family beachwear, no resort branding, no logos, no readable text except supplied greeting text, no watermark",
    },
  },
  {
    id: "card-easter",
    name: "Holiday Card — Easter",
    blurb: "Springtime card portrait — pastels, tulips, morning light.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-easter.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 spring holiday-card family portrait",
      camera:
        "Contax 645 medium format with 80mm f/2, waist-up composition with deliberate negative space low-right for a greeting",
      lighting:
        "soft low morning sun from camera-left, gentle pastel-warm fill from blossoms, dewy highlights",
      style:
        "Kodak Portra 160, pastel spring palette (blush, pale yellow, mint, cream), fine grain, bright airy editorial finish",
    },
  },
  {
    id: "card-diwali",
    name: "Holiday Card — Diwali",
    blurb:
      "Diyas, marigolds, rangoli and warm gold light. A festive card for the festival of lights.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-diwali.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 festive Diwali-card family portrait",
      camera:
        "Leica Q2 with 28mm Summilux f/1.7, eye-level chest-up composition, ample negative space upper-left for a serif greeting",
      lighting:
        "warm diya candlelight and soft indoor ambient glow, gentle gold rim light on hair and jewelry, polished holiday-card warmth",
      style:
        "Kodak Portra 400, saffron-gold-deep-teal palette, fine grain, elegant editorial-card finish",
    },
  },
  {
    id: "card-eid",
    name: "Holiday Card — Eid",
    blurb:
      "Morning light, lanterns, sweets and family gathered after prayer. Airy, joyful and refined.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-eid.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 festive Eid-al-Fitr family portrait",
      camera:
        "Fuji GFX medium format with 63mm f/2.8, gentle three-quarter composition, upper-left negative space for a greeting",
      lighting:
        "soft morning sunlight with warm lantern accents, airy highlight roll-off, calm celebratory mood",
      style:
        "Fuji Pro 400H, emerald-cream-gold palette with soft rose accents, fine grain, refined card finish",
    },
  },
  {
    id: "card-nowruz",
    name: "Nowruz Card",
    blurb:
      "A bright haft-sin table, spring flowers, mirror, candles and a poetry book. Fresh, refined and joyful.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-nowruz.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 refined Nowruz-card family portrait",
      camera:
        "Fuji GFX medium format with 63mm f/2.8, gentle eye-level three-quarter composition, selected cast placed to one side with ample negative space upper-left for a serif Nowruz greeting",
      lighting:
        "soft spring morning window light, gentle candle sparkle from the haft-sin table, fresh airy highlights, calm celebratory warmth",
      style:
        "Kodak Portra 160, luminous spring palette of cream, fresh green, sky blue, soft gold and hyacinth purple, fine grain, refined editorial-card finish",
    },
  },
  {
    id: "card-dia-de-muertos",
    name: "Holiday Card — Día de Muertos",
    blurb:
      "Marigolds, candles and a glowing ofrenda. Reverent, colorful and made for family remembrance.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-dia-de-muertos.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 Día-de-Muertos family remembrance card portrait",
      camera:
        "Leica M10 with 50mm Summilux f/1.4, eye-level composition, family foreground right with negative space top-left for a greeting",
      lighting:
        "candlelit warmth from the ofrenda with gentle magenta and cobalt accents, soft falloff, cinematic remembrance mood",
      style:
        "Kodak Portra 400, marigold-orange-magenta-cobalt palette, fine grain, respectful editorial-card finish",
    },
  },
  {
    id: "card-birthday",
    name: "Happy Birthday Card",
    blurb: "A joyful birthday card with cake, streamers, warm candlelight and room for a greeting.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-birthday.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 warm happy-birthday card portrait",
      camera:
        "Fuji GFX medium format with a 63mm f/2.8, slightly low eye-level from across the table, composition with deliberate negative space upper-left for birthday greeting text",
      lighting:
        "warm candlelight as the dominant source on faces, soft warm practical lamp fill from above, gentle highlight roll on the cake icing",
      style:
        "Fuji Pro 400H, warm joyful palette, soft halation on candle flames, fine grain, editorial-card finish",
    },
  },
  {
    id: LUXURY_CARVED_NUMBER_BIRTHDAY_THEME_ID,
    name: "Luxury Carved Number Birthday Poster",
    blurb:
      "A premium off-white paper wall with the birthday age carved deep into it, balloons and florals inside, and the child breaking the frame in a luxe 3D poster look.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-luxury-carved-number-birthday.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 professional luxury carved-number birthday card portrait",
      scene:
        "a premium off-white luxury paper textured wall with a large birthday-age number precisely carved into it, visible paper thickness, realistic inner depth, believable shadowed cut edges, soft balloons, subtle white flowers and an elegant bouquet arrangement inside the carved opening",
      composition:
        "clean minimalist luxury magazine-cover layout with the carved number dominating the frame, realistic 3D breakthrough depth at the number edge, and calm wall space reserved for the supplied greeting",
      camera:
        "medium-format premium studio photography, sharp focus, realistic skin, straight-on vertical card framing, refined negative space for wall typography and a print-ready 2:3 crop",
      lighting:
        "Warm cinematic sunlight from one side, soft rim light, realistic inner shadows inside the carved number, natural colors, no tree shadows and no fake-looking lighting",
      style:
        "Ultra-realistic high-end art direction, off-white textured paper, soft blue or palette-matched balloons, subtle white flowers, elegant celebration styling, luxury magazine-cover aesthetic, photorealistic skin, no AI artifacts",
      safety:
        "no logos, no watermark, no extra people, no fake tree shadows, no garbled typography, no fixed sample names, no fixed sample age; if the supplied card text includes an age number, the carved number should match it",
    },
  },
  {
    id: "card-halloween",
    name: "Halloween Card",
    blurb:
      "Pumpkin-light on a porch, a whisper of fog, coordinated costumes. Spooky with soft edges.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-halloween.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 warm Halloween-card family portrait",
      camera:
        "Leica Q2 with 28mm Summilux f/1.7, slightly low eye-level framing, composition with negative space on the right for a serif greeting",
      lighting:
        "warm flickering candlelight from the jack-o'-lanterns below subjects, cool dusk sky as backlight, soft fog catching the light",
      style:
        "Cinestill 800T, rich orange-and-deep-purple palette, warm halation on pumpkin flames, fine grain, playful-cinematic finish — zero gore",
    },
  },
  {
    id: "cozy-summerween-card",
    name: "Cozy Summerween Card",
    blurb:
      "A cute early-Halloween card with pumpkins, twinkle lights, friendly decor motifs, and cozy porch warmth.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-cozy-summerween-card.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 cozy summerween-card family portrait",
      scene:
        "a warm porch or living-room card setup with pumpkins, twinkle lights, paper bats, friendly sheet-ghost decor motifs, plaid blankets, candy bowls with blank wrappers and playful generic accessories",
      camera:
        "digital medium-format portrait camera with a 55mm lens, vertical greeting-card framing with deliberate negative space for card text",
      composition:
        "cozy card layout with pumpkins and lights framing the lower corners, faces clear of typography space, props secondary and gentle",
      lighting:
        "soft porch-hour or lamplight glow, warm pumpkin-like practical light, gentle fill on faces and clean shadow detail",
      style:
        "cute summerween card photography, pumpkin orange, ink black, plum purple, butter yellow and warm cream palette, cozy print-ready finish",
      safety:
        "playful seasonal decor only, no scary monsters, no jump-scare cues, no sharp props, no copyrighted costumes, no logos, no readable labels, no watermark",
    },
  },
  {
    id: "cozy-vintage-halloween-card",
    name: "Cozy Vintage Halloween Card",
    blurb:
      "A cozy Halloween card with hand-tinted postcard warmth, pumpkins, porch glow, friendly decorations, and space for a greeting.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-cozy-vintage-halloween-card.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 cozy vintage Halloween-card family portrait",
      scene:
        "a nostalgic porch or pumpkin-patch card scene with hand-tinted postcard warmth, carved pumpkins, soft garland, cozy blankets, amber lantern glow and clean greeting-card negative space",
      camera:
        "medium-format portrait camera with a 55mm lens, vertical card-ready framing, readable faces and gentle vintage depth",
      composition:
        "stable portrait-card layout with warm blank wall, sky or paper-border space reserved for supplied greeting text, decorations framing the edges",
      lighting:
        "soft amber porch light mixed with blue-hour dusk, gentle pumpkin glow, flattering face fill and low-contrast printable shadow detail",
      style:
        "vintage postcard-inspired card photography, muted pumpkin orange, sepia, cream, faded sage and soft black palette, subtle paper texture, polished print finish",
      safety:
        "friendly seasonal styling only, no frightening masks, no injury effects, no threatening scene, no occult seriousness, no famous character costumes, no logos, no watermark",
    },
  },
  {
    id: "card-thanksgiving",
    name: "Thanksgiving Card",
    blurb: "A harvest table in amber light. Gratitude, a full spread, hands clasped.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-thanksgiving.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 Thanksgiving-card family portrait",
      camera:
        "Fuji GFX medium format with 63mm f/2.8, chest-level three-quarter composition, negative space upper-right for a greeting",
      lighting:
        "warm amber candlelight from the table as dominant source, soft overcast backlight from the window, gentle bounce on faces",
      style:
        "Fuji Pro 400H, cozy autumn palette (rust, amber, cream), fine grain, editorial warmth",
    },
  },
  {
    id: "card-new-years",
    name: "New Year's Card",
    blurb: "Confetti, black-tie, a midnight toast. The year ahead looks cinematic.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-new-years.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 glamorous New-Year's-card family portrait",
      camera:
        "Arri Alexa 35 with Cooke 50mm S4, chest-up cinematic framing, negative space above for a serif year and greeting",
      lighting:
        "warm tungsten key with cinematic falloff, soft golden rim from the chandelier, specular highlights on glass and gold",
      style:
        "Kodak Vision3 500T emulation, warm cinematic glamour grade, soft halation on the gold confetti, fine grain, editorial polish",
    },
  },
  {
    id: "neo-deco-celebration-card",
    name: "Neo Deco Celebration Card",
    blurb:
      "An elegant celebration card with geometric arches, brass and chrome accents, cream-black-gold polish, and tasteful festive glamour.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-neo-deco-celebration-card.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 elegant neo-deco celebration-card family portrait",
      scene:
        "a refined celebration-card set with art-deco-inspired geometric arches, brass and chrome accents, cream wall panels, polished floor reflections and a clean greeting area",
      camera:
        "digital medium-format camera with a 65mm portrait lens, vertical card framing with deliberate negative space for greeting text",
      composition:
        "balanced arch geometry, centered vertical rhythm and a readable card layout with faces kept clear of typography space",
      lighting:
        "soft cinematic key light, warm brass glints, gentle chrome rim highlights, controlled festive sparkle and flattering face fill",
      style:
        "neo-deco editorial card design, cream, black, gold, tomato red or emerald accent palette, crisp geometry, polished print finish",
      safety:
        "no speakeasy cues, no alcohol props, no gambling references, no nightlife setting, no logos, no readable venue text, no watermark",
    },
  },
  {
    id: "poetcore-letterpress-family-card",
    name: "Poetcore Letterpress Family Card",
    blurb:
      "A tactile literary card with letterpress paper texture, blank stationery, pressed flowers, warm shelves, and refined greeting space.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-poetcore-letterpress-family-card.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 poetcore letterpress family greeting-card portrait",
      scene:
        "a quiet writing-room card scene with letterpress paper texture, blank cream stationery, sealed envelopes, pressed flowers, warm shelves, wool textures, tweed layers and walnut details",
      camera:
        "digital medium-format portrait camera with a 65mm lens, vertical card framing with face priority and tactile paper details in soft depth",
      composition:
        "balanced card layout with letterpress-textured negative space reserved for supplied greeting text, blank stationery secondary and uncluttered",
      lighting:
        "soft window light mixed with a warm desk-lamp glow, gentle amber falloff, creamy highlights and refined shadow detail",
      style:
        "poetcore editorial card photography, letterpress paper, parchment, oxblood, moss green, walnut, ivory and muted brass palette, tactile print texture, keepsake finish",
      safety:
        "original literary card setting, no author likeness, no public-figure resemblance, no readable writing except supplied greeting text, no brand logos, no watermark",
    },
  },
  {
    id: "crochet-raffia-picnic-card",
    name: "Crochet & Raffia Picnic Card",
    blurb:
      "A soft summer picnic card with crochet texture accents, raffia basket details, gingham, citrus color, and natural dewy light.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-crochet-raffia-picnic-card.webp",
    aspectRatio: "3:2",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 3:2 soft summer picnic-card family portrait",
      scene:
        "a sunny picnic setup with a gingham blanket, crochet texture accents, raffia basket and hat details, warm cream textiles, fruit, flowers and a clean card greeting area",
      camera:
        "Leica M10 with a 35mm lens, blanket-level lifestyle framing with picnic textures balanced against negative space for greeting text",
      composition:
        "print-friendly card composition with the picnic blanket as a stable foreground grid, soft diagonal grouping and airy margin for typography",
      lighting:
        "natural dewy summer light, open-shade face fill, gentle sun rim through leaves, fresh highlight detail on woven textures",
      style:
        "summer lifestyle card photography, warm cream base with citrus yellow, tomato red, lime and soft green accents, tactile crochet and raffia texture, polished print-ready finish",
      safety:
        "modest casual styling, no brands, no logos, no readable product labels, no text except user-supplied greeting, no watermark",
    },
  },
  {
    id: "card-graduation",
    name: "Graduation Card",
    blurb: "Caps, gowns, golden afternoon light. A quiet moment before the next chapter.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-graduation.jpg",
    aspectRatio: "2:3",
    supportsPets: false,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 warm graduation-card family portrait",
      camera:
        "Leica Q2 with 28mm Summilux f/1.7, chest-up three-quarter composition, negative space upper-right for a serif name and date",
      lighting:
        "warm low sun from camera-left, gentle ivy-bounce fill, soft long shadows, rim highlight on the graduation gown",
      style:
        "Kodak Portra 400, classic academic palette (deep navy gown, cream, brick red, ivy green), fine grain, dignified editorial finish",
    },
  },
  {
    id: "card-newborn",
    name: "Newborn Announcement",
    blurb: "Soft window light, a sleeping newborn, the family gathered. Tender space for a name.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-newborn.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 tender newborn-announcement family portrait",
      camera:
        "Fuji GFX medium format with 63mm f/2.8, slightly high angle looking down on the newborn, waist-up composition, ample negative space above for a name, date, weight",
      lighting:
        "soft directional window light from camera-left, airy highlight roll-off across white bedding, no harsh shadow",
      style:
        "Fuji Pro 400H, delicate muted-pastel palette (cream, blush, sage, soft linen white), fine grain, airy editorial tenderness",
    },
  },
  {
    id: "card-save-the-date",
    name: "Save the Date",
    blurb:
      "A golden-hour engagement portrait with thoughtful negative space for names, date, and city.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-save-the-date.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 romantic save-the-date engagement portrait",
      camera:
        "Contax 645 medium format with 80mm f/2 Zeiss Planar, chest-up composition, deliberate negative space lower-right for a serif greeting and date",
      lighting:
        "warm low golden-hour sun backlighting the subjects, gentle field-bounced fill, soft hair rim, dreamy haze",
      style:
        "Kodak Portra 400 medium format, romantic cream-and-blush editorial palette, fine grain, magazine wedding-editorial polish",
    },
  },
  {
    id: "card-anniversary",
    name: "Happy Anniversary Card",
    blurb:
      "A romantic anniversary portrait with soft flowers, candlelight and elegant space for a message.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-anniversary.webp",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 romantic happy-anniversary card portrait",
      camera:
        "Contax 645 medium format with 80mm f/2 Zeiss Planar, gentle chest-up composition, deliberate negative space upper-right for anniversary greeting text",
      lighting:
        "soft golden-hour or candlelit glow with warm rim light, gentle floral bounce and creamy highlight roll-off",
      style:
        "Kodak Portra 400 medium format, romantic cream-blush-gold palette, fine grain, elegant editorial-card finish",
    },
  },
  {
    id: "card-mothers-day",
    name: "Mother's Day Card",
    blurb:
      "A garden in full bloom, soft pastels and a tender airy portrait with room for a sweet note.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-mothers-day.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 tender Mother's-Day-card family portrait",
      camera:
        "Leica Q2 with 28mm Summilux f/1.7, chest-up composition, ample negative space upper-right for a serif greeting",
      lighting:
        "soft morning sun from camera-left, gentle pastel-petal bounce fill, dewy specular highlights",
      style:
        "Kodak Portra 160, blush-cream-and-fresh-green palette, fine grain, airy editorial tenderness",
    },
  },
  {
    id: "card-fathers-day",
    name: "Father's Day Card",
    blurb: "A backyard catch with the kids, golden-afternoon light, room for a warm short note.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-fathers-day.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 warm Father's-Day-card family portrait",
      scene:
        "a sunlit backyard lawn in warm afternoon light with subtle outdoor leisure props and open negative space for the greeting",
      camera:
        "Leica M10 with 35mm Summilux f/1.4, eye-level three-quarter composition, ample negative space upper-left for a serif greeting",
      lighting:
        "warm low afternoon side-light, dappled tree shadow patterns, gentle grass-bounce fill",
      style:
        "Kodak Portra 400, warm earth-tone palette (denim, oak, butter-yellow), fine grain, dignified editorial finish",
    },
  },
  {
    id: "card-lunar-new-year",
    name: "Lunar New Year Card",
    blurb:
      "Red-and-gold lanterns, dumplings on the table, the family in a moment of warmth. Space for a New Year greeting.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-lunar-new-year.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 festive Lunar-New-Year family portrait",
      camera:
        "Fuji GFX medium format with 63mm f/2.8, slightly elevated three-quarter angle from the table, ample negative space upper-left for a serif greeting in both Chinese characters and Latin script",
      lighting:
        "warm interior tungsten and red-paper-lantern glow as primary key, gentle window blue-hour fill, halation on lantern flames",
      style:
        "Fuji Pro 400H, rich red-gold-and-deep-mahogany palette, fine grain, festive editorial warmth",
    },
  },
  {
    id: "card-hanukkah",
    name: "Hanukkah Card",
    blurb:
      "A glowing menorah on a snow-dusted windowsill, the family lighting candles together. Cool blue dusk and warm flame.",
    category: "card",
    provider: "nanobanana",
    coverImage: "/samples/theme-card-hanukkah.jpg",
    aspectRatio: "2:3",
    supportsPets: true,
    acceptsCardText: true,
    spec: {
      assetType: "A 2:3 warm Hanukkah-card family portrait",
      camera:
        "Leica Q2 with 28mm Summilux f/1.7, chest-up composition just above the menorah, ample negative space upper-right for a serif greeting",
      lighting:
        "candlelight from the menorah as primary warm key on faces, soft cool blue-hour window fill behind, golden halation on each flame",
      style:
        "Cinestill 800T emulation, characteristic warm-flame-against-cool-window palette, soft halation on candle flames, fine grain, editorial tenderness",
    },
  },
];

export function getTheme(id: string): Theme {
  const t = THEMES.find((t) => t.id === id);
  if (!t) throw new Error(`Unknown theme: ${id}`);
  return t;
}

export function themesByCategory() {
  const cardOrder = new Map(
    [
      "card-christmas",
      "card-christmas-matching-pajamas",
      "card-christmas-tree-farm",
      "card-christmas-gingerbread-kitchen",
      "card-christmas-fireside-stockings",
      "card-christmas-nordic-minimal",
      "card-christmas-black-gold",
      "card-christmas-vintage-postcard",
      "card-christmas-market-lights",
      "card-christmas-funny-sweaters",
      "card-christmas-beach",
      "card-easter",
      "card-hanukkah",
      "card-diwali",
      "card-nowruz",
      "card-lunar-new-year",
      "card-eid",
      "card-dia-de-muertos",
      "cozy-vintage-halloween-card",
      "cozy-summerween-card",
      "summerween-pumpkin-glow",
      "polka-dot-porch-party",
      "butter-yellow-summer-card",
      "ocean-explorer-card",
      "neo-deco-celebration-card",
      "poetcore-letterpress-family-card",
      "crochet-raffia-picnic-card",
      "card-birthday",
      "card-luxury-carved-number-birthday",
      "card-anniversary",
      "card-save-the-date",
      "card-mothers-day",
      "card-fathers-day",
    ].map((id, index) => [id, index]),
  );

  return {
    photoreal: THEMES.filter((t) => t.category === "photoreal"),
    stylized: THEMES.filter((t) => t.category === "stylized"),
    card: THEMES.filter((t) => t.category === "card").sort(
      (a, b) =>
        (cardOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
        (cardOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER),
    ),
  };
}

// Stored as an exact composition line in custom base prompts, so provider
// assembly and retries can recognize prompt-directed framing without adding
// generation-schema fields or guessing the medium from user keywords.
export const CUSTOM_SCENE_COMPOSITION_DIRECTIVE =
  "Custom scene direction: preserve the user's requested composition and framing; use per-output variations only to fill unspecified choices without changing the requested medium, viewpoint or crop.";

/**
 * Build a PromptSpec for a custom user-described vibe.
 *
 * The composer includes the user's description from the synthetic Theme's
 * `blurb` in the scene. Keep the spec medium-neutral so illustrations,
 * voxel scenes and other requested styles do not inherit photographic
 * constraints. The model resolves the conditional photo fallback; keyword
 * matching cannot reliably identify every medium a user might describe.
 */
function buildCustomSpec(opts: { aspectRatio: AspectRatio }): PromptSpec {
  return {
    assetType: `A ${opts.aspectRatio} portrait in the medium requested by the user's scene description`,
    camera:
      "follow the viewpoint, crop, framing and depth of field requested in the scene; interpret camera directions as composition guidance for the requested medium, and choose readable framing only where unspecified",
    lighting:
      "follow the scene's requested lighting and shading, rendered consistently with its medium; where unspecified, use gentle light that keeps faces readable",
    style:
      "follow the user's requested medium, visual style, textures, palette and level of abstraction; only when no medium or visual style is specified, use a natural photographic portrait; do not add photographic skin texture, lens blur or film grain to a requested illustration or render",
    composition: CUSTOM_SCENE_COMPOSITION_DIRECTIVE,
  };
}

/** A synthetic Theme object built from a custom-vibe generation row. */
export function buildCustomTheme(opts: { description: string; aspectRatio: AspectRatio }): Theme {
  return {
    id: "custom",
    name: "Custom vibe",
    blurb: opts.description,
    // Reuse the flexible anatomy branch for any user-requested medium. This
    // does not add custom themes to the static catalog or turn them into cards.
    category: "stylized",
    provider: "nanobanana",
    coverImage: "",
    aspectRatio: opts.aspectRatio,
    supportsPets: true,
    spec: buildCustomSpec(opts),
  };
}

export function withAspectRatioOverride(theme: Theme, aspectRatio: AspectRatio): Theme {
  if (theme.aspectRatio === aspectRatio) return theme;
  return {
    ...theme,
    aspectRatio,
    spec: {
      ...theme.spec,
      assetType: theme.spec.assetType.replace(/\b[1234]:[1234]\b/u, aspectRatio),
    },
  };
}

/**
 * Resolve the right Theme for a generation row — for canned themes we look up
 * the static catalog; for themeId === "custom" we synthesize one from the
 * custom vibe description and aspect ratio stored on the generation.
 *
 * If the generation row carries its own aspectRatio (because the user chose a
 * shape override at shoot time), that overrides the theme's default so that
 * downstream refines keep the same shape.
 */
export function resolveTheme(generation: {
  themeId: string;
  customVibeDescription: string | null;
  aspectRatio: string | null;
}): Theme {
  if (generation.themeId === "custom") {
    const description =
      generation.customVibeDescription?.trim() || "A warm, honest family portrait.";
    const aspectRatio = (generation.aspectRatio as AspectRatio | null) ?? "2:3";
    return buildCustomTheme({ description, aspectRatio });
  }
  const theme = getTheme(generation.themeId);
  if (generation.aspectRatio && generation.aspectRatio !== theme.aspectRatio) {
    return withAspectRatioOverride(theme, generation.aspectRatio as AspectRatio);
  }
  return theme;
}
