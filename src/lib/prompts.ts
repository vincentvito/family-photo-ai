import type { Theme } from "./themes";
import type { Subject } from "./providers/types";

const FAMILY_POSITIVE_DIRECTIVE =
  "Keepsake mood: warm, respectful, optimistic, clean and safe-feeling";

const PROMPT_NAME_MAX_LENGTH = 60;
const PROMPT_NOTES_MAX_LENGTH = 120;

const CAMERA_FILENAME_PATTERN =
  /^(?:img|dsc|pxl|mvimg|screenshot|whatsapp\s+image|photo|image)[\s_.-]*\d/iu;
const DATETIME_STEM_PATTERN =
  /\b\d{4}[\s_.-]\d{2}[\s_.-]\d{2}(?:[\s_.-]+(?:at[\s_.-]+)?\d{1,2}[.:_-]\d{2})?/iu;
const FILE_EXTENSION_PATTERN = /\.(?:jpe?g|png|webp|heic|gif)$/iu;
const NON_NAME_CHARS_PATTERN = /^[\d_.\-\s]+$/u;

const FRAMING_CLAUSE_PATTERN =
  /\b(?:waist-up|chest-up|shoulder-up|knee-up|full-body|head-to-toe|three-quarter|medium-wide|medium-full|close-up|close crop|tight crop|wide crop|flat crop|vertical close crop|eye-level framing|waist-level|seated-level|medium framing|documentary framing|natural framing|framing|rule-of-thirds|off-center|centered head-on|triangular composition|stacked pyramid composition|straight-on composition|three-quarter composition|loose composition|right third|left third|lower third|upper third|negative space toward|subjects slightly|subjects placed|all selected people looking|valley opening)\b/iu;

const OPTICAL_KEEP_PATTERN =
  /\b(?:hasselblad|leica|fuji|nikon|canon|sony|arri|polaroid|kodak|portra|ilford|cinestill|contax|mamiya|rolleiflex|pentax|olympus|medium[- ]format|35mm|50mm|63mm|80mm|85mm|100mm|28mm|24-70mm|lens|prime|summilux|cooke|f\/\d|depth of field|bokeh|grain|falloff|imperfections|monochrom|film|camera|sensor|flash|optics)\b/iu;

const INLINE_FRAMING_PHRASE_PATTERN =
  /\b(?:with\s+)?(?:medium-wide|medium-full|waist-up|chest-up|shoulder-up|knee-up|full-body|head-to-toe|close-up|vertical close|tight|wide|flat|eye-level|waist-level|seated-level|natural medium|documentary)\s+(?:framing|crop|composition|view)\b/giu;

const REDUNDANT_UNIVERSAL_SAFETY_CLAUSE_PATTERN =
  /^no\s+(?:(?:brand\s+)?logos?|watermarks?|text)$/iu;

export type ReferenceIndexSlot =
  | {
      kind: "subject";
      subject: Subject;
      label: string;
      startIndex: number;
      endIndex: number;
    }
  | {
      kind: "location";
      path: string;
      index: number;
    };

export type BuildGenerationPromptOptions = {
  locationReferencePath?: string | null;
};

/**
 * Strip control characters, line breaks, and prompt-delimiter injection tokens
 * from untrusted user text before interpolating it into the Identity Lock.
 */
export function sanitizePromptUserText(
  raw: string | null | undefined,
  maxLength: number,
): string | null {
  if (!raw) return null;

  let cleaned = raw
    .replace(/[\r\n\t]+/gu, " ")
    .replace(/[\u0000-\u001f\u007f]/gu, "")
    .replace(/<\|[^|]*\|>/gu, " ")
    .replace(/"{3,}|`{3,}|#{2,}|<\||\|>/gu, " ")
    .replace(
      /\b(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules)\b[:;,\s-]*/giu,
      " ",
    )
    .replace(/(?:^|\s)(?:system|assistant|developer)\s*:\s*/giu, " ")
    .replace(/\s+/gu, " ")
    .trim();

  if (maxLength > 0 && cleaned.length > maxLength) {
    cleaned = cleaned.slice(0, maxLength).trim();
  }

  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Build a deterministic 1-based reference index plan that mirrors the exact
 * flattened order of `buildReferenceUrls()` and `directInputs.imageKeys`.
 */
export function buildReferenceIndexPlan(
  subjects: Subject[],
  locationReferencePath?: string | null,
): ReferenceIndexSlot[] {
  const roleCounts: Record<Subject["role"], number> = {
    adult: 0,
    child: 0,
    pet: 0,
  };
  const slots: ReferenceIndexSlot[] = [];
  let cursor = 1;

  for (const subject of subjects) {
    roleCounts[subject.role] += 1;
    const refCount = subject.referencePaths.length;
    if (refCount === 0) continue;

    const startIndex = cursor;
    const endIndex = cursor + refCount - 1;
    cursor += refCount;

    slots.push({
      kind: "subject",
      subject,
      label: formatSubjectIdentityLabel(subject, roleCounts[subject.role]),
      startIndex,
      endIndex,
    });
  }

  const trimmedLocation = locationReferencePath?.trim();
  if (trimmedLocation) {
    slots.push({
      kind: "location",
      path: trimmedLocation,
      index: cursor,
    });
  }

  return slots;
}

/**
 * Remove redundant crop/camera-distance/framing clauses from `theme.spec.camera`
 * when variant composition owns framing, while retaining camera/lens/medium character.
 */
export function stripSpecCameraFraming(camera: string): string {
  const cleanedClauses: string[] = [];

  for (const rawClause of camera.split(/[,;]/u)) {
    const clause = rawClause.replace(/\.+$/u, "").trim();
    if (!clause) continue;

    const hasFraming = FRAMING_CLAUSE_PATTERN.test(clause);
    if (!hasFraming) {
      cleanedClauses.push(clause);
      continue;
    }

    if (OPTICAL_KEEP_PATTERN.test(clause)) {
      const stripped = clause
        .replace(INLINE_FRAMING_PHRASE_PATTERN, "")
        .replace(/\s{2,}/gu, " ")
        .replace(/\s+with\s*$/iu, "")
        .trim();
      if (stripped) {
        cleanedClauses.push(stripped);
      }
    }
  }

  return cleanedClauses.join(", ").replace(/\.+$/u, "").trim();
}

/**
 * Deduplicate universal negative clauses (`no logos`, `no brand logos`,
 * `no watermark(s)`, bare `no text`) already stated in `Hard constraints:`,
 * while strictly preserving qualified text rules and theme-specific safety rules.
 */
export function consolidateSafetyLine(specSafety?: string | null): string | null {
  if (!specSafety || !specSafety.trim()) return null;

  const kept: string[] = [];
  for (const rawClause of specSafety.split(/[,;]/u)) {
    const clause = rawClause.replace(/\.+$/u, "").trim();
    if (!clause) continue;
    if (REDUNDANT_UNIVERSAL_SAFETY_CLAUSE_PATTERN.test(clause)) continue;
    kept.push(clause);
  }

  return kept.length > 0 ? kept.join(", ") : null;
}

/**
 * Compose the stable part of the prompt with a front-loaded Identity Lock at
 * token position 0. Per-output variation prompts own the exact pose, crop and
 * sub-location so those details do not fight the theme.
 */
export function buildGenerationPrompt(
  theme: Theme,
  subjects: Subject[],
  wardrobeNote?: string | null,
  cardText?: string | null,
  options?: BuildGenerationPromptOptions,
): string {
  const { spec } = theme;
  const children = subjects.filter((subject) => subject.role === "child").length;
  const pets = subjects.filter((subject) => subject.role === "pet").length;
  const scene = spec.scene ?? `${theme.blurb.trim()} ${spec.lighting}`;
  const composition =
    spec.composition ??
    "theme-appropriate spatial arrangement; final crop, subject size, lens feel, and camera distance are controlled by the variant composition mode";
  const consolidatedSafety = consolidateSafetyLine(spec.safety);

  const sections: string[] = [
    buildIdentityLockSection(subjects, options?.locationReferencePath ?? null),
    sentence(spec.assetType),
    `Scene: ${sentence(selectedCastLanguage(scene))}`,
    `Style: ${sentence(selectedCastLanguage(spec.style))}`,
    `Camera and framing: ${sentence(selectedCastLanguage(spec.camera))}`,
    `Lighting: ${sentence(selectedCastLanguage(spec.lighting))}`,
    `Composition anchor: ${sentence(selectedCastLanguage(composition))}`,
    buildRosterDirective(subjects),
    buildHardConstraints({ children, pets, category: theme.category }),
  ];

  if (consolidatedSafety) {
    sections.push(`Safety: ${sentence(selectedCastLanguage(consolidatedSafety))}`);
  }

  sections.push(sentence(FAMILY_POSITIVE_DIRECTIVE));

  if (wardrobeNote && wardrobeNote.trim()) {
    sections.push(`Wardrobe and mood note: ${sentence(selectedCastLanguage(wardrobeNote.trim()))}`);
  }

  if (cardText && cardText.trim()) {
    sections.push(buildCardTextDirective(cardText.trim()));
  }

  sections.push(`Aspect ratio: ${theme.aspectRatio}.`);

  return sections.join("\n\n");
}

/** Framework part 7: explicit text directive, used for card themes. */
export function buildCardTextDirective(cardText: string): string {
  return [
    `Within the image's deliberate negative space,`,
    `render the exact text "${cardText}"`,
    `as a warm-cream (or deep-umber where it better contrasts the background) serif greeting,`,
    `thin-to-regular weight, tastefully sized and kerned,`,
    `with subtle edge contrast for legibility.`,
    `No watermarks, no other text anywhere in the image.`,
  ].join(" ");
}

/**
 * Produce a natural phrase describing the subjects without implying a
 * larger family than the uploaded references contain.
 */
export function describeFamily(subjects: Subject[]): string {
  if (subjects.length === 0) return "The subjects photographed together";

  if (subjects.length === 1) {
    const subject = subjects[0];
    return subject.role === "pet" ? `The ${petLabel(subject)}` : "The person";
  }

  const adults = subjects.filter((s) => s.role === "adult");
  const kids = subjects.filter((s) => s.role === "child");
  const pets = subjects.filter((s) => s.role === "pet");

  const parts: string[] = [];
  if (adults.length) parts.push(countPhrase(adults.length, "adult"));
  if (kids.length) parts.push(countPhrase(kids.length, "child", "children"));
  if (pets.length) parts.push(describePets(pets));

  const composition = joinWithAnd(parts);
  return `Subjects: ${composition}, shown as the complete group`;
}

function buildIdentityLockSection(
  subjects: Subject[],
  locationReferencePath?: string | null,
): string {
  const count = subjects.length;
  const adults = subjects.filter((subject) => subject.role === "adult").length;
  const children = subjects.filter((subject) => subject.role === "child").length;
  const pets = subjects.filter((subject) => subject.role === "pet").length;
  const plan = buildReferenceIndexPlan(subjects, locationReferencePath);
  const subjectSlots = plan.filter(
    (slot): slot is Extract<ReferenceIndexSlot, { kind: "subject" }> => slot.kind === "subject",
  );
  const locationSlot = plan.find(
    (slot): slot is Extract<ReferenceIndexSlot, { kind: "location" }> => slot.kind === "location",
  );

  const lines: string[] = ["Identity lock:", buildSubjectLine(count, adults, children, pets)];

  if (subjectSlots.length === 0 && !locationSlot) {
    lines.push("Reference identity map: none.");
  } else {
    if (subjectSlots.length > 0) {
      const mappedEntries = subjectSlots.map(
        (slot) => `${formatReferenceRange(slot.startIndex, slot.endIndex)} is ${slot.label}`,
      );
      lines.push(`Reference identity map: ${mappedEntries.join(", ")}.`);
    }
    if (locationSlot) {
      lines.push(
        `Reference image ${locationSlot.index} is the background location/environment reference only - use only its setting, architecture, and lighting; ignore and do not copy any people or faces from it.`,
      );
    }
  }

  const spatialPlacement = buildSpatialPlacementLine(subjects, subjectSlots);
  if (spatialPlacement) {
    lines.push(spatialPlacement);
  }

  lines.push(
    "Each subject reference image represents one distinct subject. Preserve each subject's exact facial structure, eye/nose/mouth geometry, skin tone, hair, and age cues. Do not merge, duplicate, replace, or rename subjects.",
  );
  lines.push(
    "Lighting and scale integration: Relight every subject seamlessly into this single shared scene lighting and color temperature; discard original reference shadows, flash highlights, selfie lens distortion, and reference clothing. Normalize relative head sizes to realistic real-world scale regardless of how closely each reference photo is framed, never cut-and-pasted.",
  );

  return lines.join("\n");
}

function buildSpatialPlacementLine(
  subjects: Subject[],
  subjectSlots: Extract<ReferenceIndexSlot, { kind: "subject" }>[],
): string | null {
  if (subjects.length < 3) return null;

  const slotBySubject = new Map(subjectSlots.map((slot) => [slot.subject, slot]));
  const roleCounts: Record<Subject["role"], number> = {
    adult: 0,
    child: 0,
    pet: 0,
  };

  const entries = subjects.map((subject) => {
    roleCounts[subject.role] += 1;
    const slot = slotBySubject.get(subject);
    const label = slot?.label ?? formatSubjectIdentityLabel(subject, roleCounts[subject.role]);
    const refTag = slot ? ` (${formatReferenceRange(slot.startIndex, slot.endIndex)})` : "";
    return {
      role: subject.role,
      text: `${label}${refTag}`,
    };
  });

  const antiBlending =
    "Keep each person's face strictly distinct from every other subject; never average, blend, merge, or swap facial features, skin tone, hair, or age cues between reference images.";

  if (entries.length === 3) {
    const positions = ["left", "center", "right"];
    const placed = entries.map((entry, index) => `${positions[index]} - ${entry.text}`);
    return `Spatial placement: From left to right: ${placed.join("; ")}. ${antiBlending}`;
  }

  const adultEntries = entries.filter((entry) => entry.role === "adult");
  const frontEntries = entries.filter((entry) => entry.role !== "adult");

  if (adultEntries.length > 0 && frontEntries.length > 0) {
    const backRow = adultEntries.map((entry) => entry.text).join("; ");
    const frontRow = frontEntries.map((entry) => entry.text).join("; ");
    return `Spatial placement: Back row left to right: ${backRow}; front row centered or beside them with every face unobstructed: ${frontRow}. ${antiBlending}`;
  }

  const linear = entries.map((entry, index) => `position ${index + 1} - ${entry.text}`);
  return `Spatial placement: From left to right across the frame: ${linear.join("; ")}. ${antiBlending}`;
}

function isUsableDisplayName(name: string): boolean {
  if (CAMERA_FILENAME_PATTERN.test(name)) return false;
  if (DATETIME_STEM_PATTERN.test(name)) return false;
  if (FILE_EXTENSION_PATTERN.test(name)) return false;
  if (NON_NAME_CHARS_PATTERN.test(name)) return false;
  return true;
}

function formatSubjectIdentityLabel(subject: Subject, roleCounter: number): string {
  const sanitizedName = sanitizePromptUserText(subject.name, PROMPT_NAME_MAX_LENGTH);
  const sanitizedNotes = sanitizePromptUserText(subject.notes, PROMPT_NOTES_MAX_LENGTH);
  const hasUsableName = sanitizedName !== null && isUsableDisplayName(sanitizedName);

  if (subject.role === "pet") {
    const species = petLabel(subject);
    const petDescriptor =
      species === "pet"
        ? sanitizedNotes
          ? `pet, ${sanitizedNotes}`
          : "pet"
        : sanitizedNotes
          ? `pet - ${species}, ${sanitizedNotes}`
          : `pet - ${species}`;

    if (hasUsableName) {
      return `${sanitizedName} (${petDescriptor})`;
    }
    return sanitizedNotes
      ? `${species} ${roleCounter} (${sanitizedNotes})`
      : `${species} ${roleCounter}`;
  }

  if (hasUsableName) {
    return sanitizedNotes
      ? `${sanitizedName} (${subject.role}, ${sanitizedNotes})`
      : `${sanitizedName} (${subject.role})`;
  }

  return sanitizedNotes
    ? `${subject.role} ${roleCounter} (${sanitizedNotes})`
    : `${subject.role} ${roleCounter}`;
}

function formatReferenceRange(startIndex: number, endIndex: number): string {
  return startIndex === endIndex
    ? `reference image ${startIndex}`
    : `reference images ${startIndex}-${endIndex}`;
}

function sentence(text: string): string {
  const trimmed = text.trim();
  return /[.!?]$/u.test(trimmed) ? trimmed : `${trimmed}.`;
}

function selectedCastLanguage(text: string): string {
  return text
    .replace(/\bselected cast\b/giu, "subjects")
    .replace(/\bfamily-friendly\b/giu, "group-friendly")
    .replace(/\bfamily\b/giu, "group")
    .replace(/\beveryone\b/giu, "the subjects");
}

function buildSubjectLine(count: number, adults: number, children: number, pets: number): string {
  const parts: string[] = [];
  if (adults > 0) parts.push(`${adults} ${adults === 1 ? "adult" : "adults"}`);
  if (children > 0) parts.push(`${children} ${children === 1 ? "child" : "children"}`);
  if (pets > 0) parts.push(`${pets} ${pets === 1 ? "pet" : "pets"}`);

  return `Subjects: exactly ${countPhrase(count, "subject")} only: ${joinWithAnd(parts)}.`;
}

function buildHardConstraints({
  children,
  pets,
  category,
}: {
  children: number;
  pets: number;
  category: Theme["category"];
}): string {
  const anatomyRule =
    category === "photoreal"
      ? "Maintain coherent realistic anatomy, facial structure, limb proportions, and clean subject separation."
      : "Maintain coherent theme-appropriate anatomy, facial structure, limb proportions, and clean subject separation.";
  const scaleRule =
    children > 0
      ? "Maintain realistic adult-child height differences."
      : "Maintain consistent head scale and body proportions.";

  return [
    "Hard constraints:",
    "No background people, posters with faces, reflections of people, duplicated subjects, logos, text, or watermark.",
    `${anatomyRule} ${scaleRule}`,
    pets > 0 ? "Selected pets must remain animals, not people, dolls, statues, or mascots." : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function buildRosterDirective(subjects: Subject[]): string {
  const pets = subjects.filter((subject) => subject.role === "pet");
  const backgroundRule =
    pets.length === 0
      ? "Keep the background free of extra people, duplicate faces, posters and reflections."
      : "Keep the background free of extra people, duplicate faces, posters, reflections and unselected animals.";

  return [
    pets.length > 0
      ? "Selected pet references are required cast members and must appear as animals, not as extra adults, children, dolls, statues, mascots or human subjects."
      : "",
    pets.length > 0
      ? "When shot directions describe human poses, gestures, hands, feet, clothing or regalia, apply those details only to adult and child subjects; place selected pets naturally beside the people, held safely by a person, seated on a cushion, at their feet, or on nearby furniture as the scene allows."
      : "",
    subjects.length === 1
      ? "If the theme wording implies a group, reinterpret it as one selected subject only."
      : "If the theme wording implies a larger group, reinterpret it as these exact subjects.",
    backgroundRule,
  ]
    .filter(Boolean)
    .join(" ");
}

function countPhrase(n: number, singular: string, plural?: string): string {
  const words = ["one", "two", "three", "four", "five", "six", "seven", "eight"];
  const word = n <= 8 ? words[n - 1] : String(n);
  const form = n === 1 ? singular : (plural ?? `${singular}s`);
  return `${word} ${form}`;
}

function describePets(pets: Subject[]): string {
  const labels = pets.map(petLabel);
  const grouped = labels.reduce<Record<string, number>>((counts, label) => {
    counts[label] = (counts[label] ?? 0) + 1;
    return counts;
  }, {});

  return joinWithAnd(Object.entries(grouped).map(([label, count]) => countPhrase(count, label)));
}

function petLabel(subject: Subject): string {
  const source = `${subject.name} ${subject.notes ?? ""}`.toLowerCase();
  if (/\b(cat|kitten|kitty|feline|tabby|siamese|calico|persian|maine\s+coon)\b/u.test(source)) {
    return "cat";
  }
  if (
    /\b(dog|puppy|pup|canine|retriever|labrador|poodle|beagle|bulldog|terrier|husky|corgi|shepherd|spaniel|dachshund|chihuahua|pug|boxer|collie|hound|doodle|shiba)\b/u.test(
      source,
    )
  ) {
    return "dog";
  }
  if (/\b(rabbit|bunny)\b/u.test(source)) return "rabbit";
  if (/\b(bird|parrot|parakeet|cockatiel|canary)\b/u.test(source)) return "bird";
  return "pet";
}

function joinWithAnd(parts: string[]): string {
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
