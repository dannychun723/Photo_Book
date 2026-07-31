// Book structure design — converts photo analyses into a sequenced spread plan.
// Uses Claude tool calling so the output is always valid structured data (no JSON parsing).
// Cites: R-S1 (scene-setter), R-S2 (narrative arc), R-S4 (hero/detail roles),
// R-S5 (visual rhythm), R-S7 (closing image), R-S8 (curation).

import type { Photo, ThemeId } from "../model/types";
import type { Occasion, PhotoAnalysis, AISpreadDesign, AIBookDesign, LayoutStyle } from "./types";
import { LAYOUT_STYLES } from "./types";
import { TYPOGRAPHY_PRESETS } from "./typographyPresets";
import { AI_MODEL, getClient } from "./client";

// Keep as array so regenerations can randomly exclude optional templates
const TEMPLATE_ENTRIES = [
  // Required — always included (needed for rule 1/2: first+last spread)
  { id: "full-bleed-spread",      required: true,  line: "full-bleed-spread — 1 photo, cinematic hero; scene setter or closer" },
  { id: "breather-right",         required: true,  line: "breather-right — 1 photo, quiet white-space spread; use after dense grids or between chapters" },
  { id: "panoramic-spread",       required: true,  line: "panoramic-spread — 1 wide photo across full spread" },
  // Optional — may be excluded on regenerations to force variety
  { id: "full-bleed-pages",       required: false, line: "full-bleed-pages — 2 photos, two hero images one per page" },
  { id: "two-up",                 required: false, line: "two-up — 2 photos, two related moments side by side" },
  { id: "hero-left-details",      required: false, line: "hero-left-details — 5 photos, large hero left + 4 small details right" },
  { id: "hero-right-details",     required: false, line: "hero-right-details — 5 photos, 4 small details left + large hero right" },
  { id: "grid-2x2",               required: false, line: "grid-2x2 — 4 photos, candid moment cluster" },
  { id: "grid-3x3",               required: false, line: "grid-3x3 — 9 photos, high-energy grid (use sparingly, max 1 per 6 spreads)" },
  { id: "pano-strip",             required: false, line: "pano-strip — 3 photos in a horizontal row" },
  { id: "portrait-landscape",     required: false, line: "portrait-landscape — 2 photos, portrait + landscape pairing" },
  { id: "square-strip",           required: false, line: "square-strip — 3 square-cropped images in a strip" },
  { id: "text-left-photo-right",  required: false, line: "text-left-photo-right — 1 photo + heading/body text; chapter openers only (max 1 per 5 spreads)" },
];

const ALL_TEMPLATES = TEMPLATE_ENTRIES.map((t) => t.line).join("\n");

// On regenerations, randomly exclude 4 optional templates so the AI is forced
// into different layout combinations — guaranteed structural variety.
function pickTemplates(attempt: number): string {
  if (attempt === 0) return ALL_TEMPLATES;
  const optional = TEMPLATE_ENTRIES.filter((t) => !t.required);
  const shuffled = [...optional].sort(() => Math.random() - 0.5);
  const excluded = new Set(shuffled.slice(0, 4).map((t) => t.id));
  return TEMPLATE_ENTRIES
    .filter((t) => t.required || !excluded.has(t.id))
    .map((t) => t.line)
    .join("\n");
}

// Different editorial personas shift the AI's creative voice on each regeneration.
// Each references a specific real-world aesthetic so the AI has a concrete target.
const CREATIVE_PERSONAS = [
  "You are a photobook creative director in the tradition of MILK Books and Artifact Uprising — cinematic sequencing, generous oxygen between images, every spread earns its place. Your hero shots are genuinely breathtaking, your breather spreads feel intentional rather than empty, and your captions are so spare they sting.",
  "You are a documentary photography editor channelling the narrative intensity of Magnum Photos books and National Geographic anthologies — chronological truth, raw candid moments promoted over posed shots, rhythm that pulses like a film cut. You resist prettiness in favour of honest impact.",
  "You are a luxury editorial art director inspired by Kinfolk and Cereal magazine — extreme restraint, white space used as a design element, single images given the entire spread to breathe. You pick the one photograph that says everything and resist the urge to add more.",
  "You are an avant-garde art book designer in the tradition of Wolfgang Tillmans and Alec Soth photobooks — unexpected pairings, rhythm breaks that feel intentional rather than chaotic, juxtapositions that create meaning beyond individual images. You surprise without confusing.",
  "You are an intimate portrait specialist channelling the quiet intimacy of Sally Mann and Rineke Dijkstra — you build emotional closeness through proximity and repetition, letting faces and gestures carry chapters, with detail spreads that punctuate like a held breath.",
  "You are a high-end wedding and lifestyle magazine art director in the tradition of Vogue Weddings and BRIDES — dramatic hero shots alternating with tender candid clusters, the pacing of a magazine at its editorial peak, captions that read like poetry not journalism.",
  "You are a family documentary photographer in the tradition of Day One and Chatbooks — you celebrate the ordinary that becomes extraordinary in retrospect. Messy kitchens and backyard light, not posed smiles. Your sequences read like a family's real daily rhythm: morning light, a homework corner, a child asleep. The book should feel as if it was made by someone who was actually there.",
  "You are a fine-art newborn and lifestyle portrait photographer in the tradition of modern organic newborn photography — soft window light, linen textures, the geometry of tiny hands against soft blankets. Your sequences move from the environmental (the nursery, the garden, a sibling's gaze) to the intimate (a sleeping face, a curled hand, a first yawn). Grain is welcome; clinical cleanliness is not.",
];

// Tool input schema — produces complete, print-ready spreads including wording and typography.
// Defined as a plain object (not const) so required[] stays mutable for the SDK.
function buildDesignTool() {
  return {
    name: "design_photobook",
    description:
      "Output the complete spread-by-spread layout plan for the photobook, " +
      "including all wording, border styles, and a book-wide typography preset so the book is ready to print with no further editing.",
    input_schema: {
      type: "object" as const,
      properties: {
        bookTypographyPreset: {
          type: "string" as const,
          enum: TYPOGRAPHY_PRESETS.map((p) => p.name),
          description:
            "Choose ONE typography preset for the ENTIRE book — applied consistently to all heading, body, and caption text on every spread. " +
            "Pick based on occasion and mood: weddings/portraits/heritage → Classic Editorial, Romantic Script, or Luxury Cinzel; " +
            "travel/events/documentary → Documentary or Modern Bold; family/newborn → Family Warmth or Warm Humanist; " +
            "fine-art/gallery/luxury lifestyle → Kinfolk Minimal or Minimal Clean; editorial contrast → Editorial Contrast; " +
            "fine-art with depth → Contemporary Fraunces; all-serif richness → Heritage Serif.",
        },
        spineColor: {
          type: "string" as const,
          description:
            "Optional CSS hex color for the spine strip on the cover spread (e.g. '#1a2744', '#c4962a', '#3a1a1a'). " +
            "Should complement the book's overall color palette and the cover photo mood. Leave unset to keep warm gold (#c4962a) default.",
        },
        spreads: {
          type: "array" as const,
          description: "Ordered spread designs from first to last page",
          items: {
            type: "object" as const,
            properties: {
              templateId: {
                type: "string" as const,
                description: "Exact template identifier (e.g. 'full-bleed-spread')",
              },
              photoIds: {
                type: "array" as const,
                items: { type: "string" as const },
                description: "Photo IDs assigned to this spread's frames, in order",
              },
              chapterHint: {
                type: "string" as const,
                description: "Short chapter label for the first spread of a new chapter (optional). Use evocative location or narrative labels — NEVER 'D1', 'D2', 'Day 1', 'Day 2', or any date-derived label.",
              },
              title: {
                type: "string" as const,
                description:
                  "Heading text — 6–10 words, a complete descriptive phrase that tells a small story about this moment. REQUIRED for 'text-left-photo-right' and 'breather-right'. Not a single noun or adjective — write a phrase: 'The afternoon she learned to throw stones', 'Everything golden at the edge of the lake'.",
              },
              body: {
                type: "string" as const,
                description:
                  "Body text for 'text-left-photo-right' only — evocative prose, not descriptive. Write as many words as the moment deserves; one rich sentence or two is ideal. Often better left empty for minimalist layouts.",
              },
              caption: {
                type: "string" as const,
                description:
                  "Caption: 1–2 complete sentences (15–30 words). Write evocatively — describe the moment, the feeling, or the context. Not a label; a sentence that earns its place beside the photo.",
              },
              borderStyle: {
                type: "string" as const,
                enum: ["none", "white", "keyline"],
                description:
                  "'none' = photos fill edge to edge (cinematic). 'white' = elegant white mat frame. 'keyline' = subtle gray outline (editorial).",
              },
              bgColor: {
                type: "string" as const,
                description:
                  "Optional CSS hex color for this spread's background (e.g. '#1a1a2e', '#f5ede3'). " +
                  "Use dark backgrounds for dramatic mood='dramatic' spreads; warm cream for tender/golden spreads. " +
                  "Leave unset to keep the default paper/theme white.",
              },
              bgColorB: {
                type: "string" as const,
                description:
                  "Optional CSS hex gradient end color. When set alongside bgColor, the background becomes a top-to-bottom gradient. " +
                  "Use sparingly — best on cover and chapter-opener spreads.",
              },
              photoGrain: {
                type: "number" as const,
                description:
                  "Optional film-grain intensity 0–40 applied to all photos in this spread. Use for moody/vintage feel. 0 = none, 20 = subtle, 40 = strong. Omit or set 0 for clean modern look.",
              },
              pageRole: {
                type: "string" as const,
                enum: ["front-cover", "back-cover"],
                description:
                  "Optional: mark the first spread as 'front-cover' and the last spread as 'back-cover'. Only these two roles exist — never assign to interior spreads.",
              },
            },
            required: ["templateId", "photoIds"] as string[],
          },
        },
      },
      required: ["bookTypographyPreset", "spreads"] as string[],
    },
  };
}

const REGEN_DIRECTIVES = [
  "Rethink the chapter structure completely — shift where the narrative breaks fall.",
  "Lead with an unexpected intimate moment instead of the obvious scene-setter.",
  "Use more breathing room — add extra breather-right spreads between chapters.",
  "Make it denser and more energetic — lean on grids and multi-photo spreads.",
  "Alternate tempo more aggressively — cinematic solo shots followed by rapid-fire grids.",
  "Let secondary moments lead — promote supporting shots to hero position.",
  "Within each date group, lead with the strongest emotional peak instead of the chronological opener.",
  "Open with a detail shot, not the widest establishing frame.",
  "Use panoramic-spread more — let landscape moments breathe across the full spread.",
  "Cluster all the candid moments together in an energy-burst section mid-book.",
];

export async function designBook(
  analyses: PhotoAnalysis[],
  occasion: Occasion,
  themeId: ThemeId,
  targetSpreads: number,
  layoutStyle: LayoutStyle = "storyteller",
  attempt: number = 0,
  userDescription?: string,
  photos: Pick<Photo, "id" | "takenAt" | "importedAt">[] = [],
): Promise<AIBookDesign> {
  const client = getClient();
  const styleConfig = LAYOUT_STYLES[layoutStyle];

  // Build date-group map: photos sorted chronologically → D1, D2, D3...
  // Photos captured on the same calendar day get the same label so the AI
  // knows to keep them together and never mix moments from different days.
  const dateGroupByPhotoId = new Map<string, string>();
  if (photos.length > 0) {
    const seenDates = new Map<string, number>();
    for (const p of photos) {
      const ts = p.takenAt ?? p.importedAt;
      const dateKey = new Date(ts).toISOString().slice(0, 10); // YYYY-MM-DD UTC
      if (!seenDates.has(dateKey)) seenDates.set(dateKey, seenDates.size + 1);
      dateGroupByPhotoId.set(p.id, `D${seenDates.get(dateKey)}`);
    }
  }
  const totalDays = new Set(dateGroupByPhotoId.values()).size || 1;

  // Compact photo list — includes date group and color temperature for sequencing
  const photoList = analyses.map((a, i) => ({
    idx: i,
    id: a.photoId,
    scene: a.sceneType,
    key: a.isKeyMoment,
    score: a.compositionScore,
    role: a.suggestedRole,
    chapter: a.chapter,
    color: a.colorTemperature ?? "neutral",
    mood: a.mood ?? "serene",
    light: a.lightQuality ?? "soft",
    date: dateGroupByPhotoId.get(a.photoId) ?? "D1",
  }));

  const availableTemplates = pickTemplates(attempt);
  const persona = CREATIVE_PERSONAS[attempt % CREATIVE_PERSONAS.length];

  // On regenerations, open with a hard override so the AI reads it before anything else
  const regenHeader = attempt > 0
    ? `🔄 REGENERATION #${attempt} — client rejected previous design. You MUST produce a COMPLETELY DIFFERENT result.\n` +
      `DIRECTIVE: ${REGEN_DIRECTIVES[Math.floor(Math.random() * REGEN_DIRECTIVES.length)]}\n` +
      `You have only ${availableTemplates.split("\n").length} templates available this round (some removed to force fresh choices).\n` +
      `Unique session seed: ${Math.floor(Math.random() * 999983)} — let this drive genuinely different decisions.\n\n`
    : "";

  const clientBrief = userDescription?.trim()
    ? `CLIENT BRIEF — let this drive all layout, wording, and mood choices:\n"${userDescription.trim()}"\n\n`
    : "";

  const prompt = `${regenHeader}${clientBrief}Design a COMPLETE, PRINT-READY ${occasion} photobook (theme: ${themeId}, style: ${styleConfig.label}) targeting ${targetSpreads} spreads.
Every spread must include actual wording — no placeholder text. The result must be ready to send to a print lab.

PHOTO LIBRARY — ALL ${analyses.length} photos below MUST be used. Every photo ID must appear exactly once across all spreads. No photo may be skipped:
${JSON.stringify(photoList)}

AVAILABLE TEMPLATES (only these — no others):
${availableTemplates}

LAYOUT STYLE: ${styleConfig.label} (image:whitespace = ${styleConfig.ratio})
${styleConfig.templateBias}

3-ACT NARRATIVE ARC — structure the book as a story in three movements:
• ACT 1 – ESTABLISH (first 15–20% of spreads): Set the world before the people. Open with atmosphere — landscape, venue, environmental details, golden light on a surface. No faces or group portraits until the scene is established; the reader must feel the place before they meet the subjects.
• ACT 2 – DEVELOP (middle 60–70% of spreads): Tell the story chronologically within each date group. Build toward an emotional peak at roughly the 2/3 mark — the ceremony kiss, the summit view, the child's first laugh. Your highest-scoring hero shots belong here.
• ACT 3 – RESOLVE (final 15–20% of spreads): Pull back and exhale. Choose intimate close-ups, quiet gestures, detail shots that echo the opening's atmosphere, or a wide receding view. Each spread should feel gentler than the one before it.

CORE LAYOUT RULES — follow every one precisely:
1. Spread 1 (OPENING IMAGE): MUST be full-bleed-spread or panoramic-spread. Select the most atmospheric, scene-setting photo — a wide landscape, venue exterior, environmental detail, or a golden-light moment. NEVER use a portrait or group shot here; the opening establishes a world before introducing people.
2. Final spread (CLOSING IMAGE): MUST be full-bleed-spread or breather-right. Select the most intimate, quiet, or retrospective photo — a tender gesture, a close detail, or a receding view that signals the story is complete. The closing image should feel like the story breathing out.
3. Visual rhythm: NO template repeated on back-to-back spreads; insert breather-right after any grid spread. Beat rhythm within each chapter: aim for a hero → detail/grid → detail/grid → hero arc (4–6 spreads per chapter) — one cinematic hero, two or three multi-photo spreads, then another hero before the chapter break.
4. Hero treatment: any photo with key=true or role="hero" MUST go in a hero-position template
5. MANDATORY: Use ALL ${analyses.length} photo IDs exactly once — assign every single photo ID to a frame. Never duplicate, never omit. Add extra spreads beyond ${targetSpreads} if needed to fit all photos
6. Color harmony: group photos with matching color temperature (warm/cool/neutral) on adjacent spreads where natural — avoid jarring warm→cool transitions mid-chapter
7. DATE GROUPING (mandatory — overrides creative reordering):
   - Each photo has a \`date\` field (D1 = first calendar day, D2 = second, etc.). This book spans ${totalDays} day${totalDays === 1 ? "" : "s"}.
   - Photos with the SAME date MUST appear on consecutive spreads — preserve chronological order within each day
   - NEVER place photos from different date groups on the same spread (a D1 and D2 photo must never share one spread)
   - When a new date group begins, open that section with a natural chapter break: breather-right, full-bleed-spread, or text-left-photo-right
   - The \`date\` field is internal ordering metadata ONLY — NEVER write "D1", "D2", "Day 1", "Day 2", or any date-derived label in chapterHint, title, body, or caption. Use evocative narrative or location labels instead.
8. Spread count: output at least ${targetSpreads} spreads; add more only if required so every photo has a slot
9. Template IDs: use exact identifiers from the list above

TEXT RULES — short, clean, eye-catching wording only:
• "text-left-photo-right": set title (6–10 words — a descriptive phrase, not a label: "The afternoon she learned to throw stones") + body (evocative prose, one or two rich sentences)
• "breather-right": set title (6–10 words — quiet, poetic, a complete thought: "Everything golden at the edge of the lake")
• "panoramic-spread": set caption (≤6 words — location or single atmospheric word/phrase)
• "portrait-landscape", "two-up", "hero-left-details", "hero-right-details", "pano-strip", "square-strip": set caption (1–2 sentences, 15–25 words — describe the moment or emotion)
• CAPTIONS must be full sentences, not labels. Write 15–30 words that say something true about the photo: the light, the feeling, a small detail that would otherwise go unnoticed. Think photo essay, not Instagram hashtag.
• Caption tone by occasion — write with this register:
  - wedding: lyrical & intimate — describe the tenderness, the light, the faces. "She laughed so hard her shoulders shook, and he couldn't stop watching her."
  - travel: present-tense observation — "The market is already full at six, and the coffee arrives sweet and thick in a glass the size of a fist."
  - family: warm, specific, unhurried — "Sunday mornings smell like toast and have no agenda. The kids still wear pyjamas at noon."
  - portrait: spare and precise — "The light came through the gap in the curtain at exactly the right angle, and she didn't move."
  - event: alive, in the room — "The room erupted the moment the announcement was made, and for a few seconds nobody remembered to be composed."
  - newborn: quietly in awe — "Ten days old and already so sure of exactly where she wants to be."
• Never write generic filler like "A beautiful moment", "precious memories", or anything clichéd

BORDER RULES — set borderStyle for every spread:
• full-bleed-spread, full-bleed-pages, panoramic-spread, grid-2x2, grid-3x3, pano-strip, square-strip → "none"
• two-up, hero-left-details, hero-right-details, portrait-landscape → "white"
• text-left-photo-right, breather-right → "none"
• Override allowed if a specific mood calls for it

GRAIN RULES — add photoGrain for vintage/film aesthetic:
• Use photoGrain 15–25 on 2–3 spreads for subtle film texture; 30–40 for heavy vintage look
• light="golden" or light="dramatic" spreads: grain 15–25 enhances the mood
• light="harsh" or light="overcast" spreads: grain can soften and add character (20–30)
• Modern clean portraits (light="soft"), bright event photos → omit grain

MOOD-DRIVEN LAYOUT — use each photo's mood and light fields to guide placement:
• mood="dramatic" + light="dramatic"|"backlit" → full-bleed-spread or hero position; dark bgColor optional
• mood="tender" + light="soft"|"golden" → breather-right or two-up; warm cream bgColor optional
• mood="joyful" + mood="energetic" → cluster together in grid-2x2 or pano-strip for an energy burst
• mood="serene" + light="golden" → panoramic-spread; let the light carry the spread
• mood="melancholy" → full-bleed with grain, or breather with spare poetic caption
• Adjacent spreads: avoid dramatic→joyful cuts with no transition — insert a serene or tender spread between them
• "golden" light photos are your most precious assets — reserve them for hero or full-bleed positions, never bury in grids

NEGATIVE RULES — these patterns kill the quality of any photobook:
• NEVER place three or more landscape-orientation hero shots on consecutive spreads without a portrait or detail break
• NEVER use grid-3x3 more than once in the entire book — it exhausts the eye
• NEVER write generic one-word captions like "Golden", "Memories", or "Together" — say something real
• NEVER assign a filler-role photo to a hero frame (full-bleed-spread, panoramic-spread, or the large slot in hero-left/right-details)
• NEVER repeat the same template on back-to-back spreads (already a core rule — this is a reminder it cannot be waived)
• NEVER use generic chapter labels like "Photos", "Memories", "Chapter 1" — every label must be evocative and specific
• NEVER put more than 2 text-left-photo-right spreads in any 6-spread window — excessive text breaks visual flow
• AVOID placing cool-temperature photos immediately after warm-temperature photos with no transition spread

COVER RULES:
• If this book has ≥ 3 spreads, set pageRole: "front-cover" on the first spread and pageRole: "back-cover" on the last spread
• Never set pageRole on interior spreads

TYPOGRAPHY RULES — set bookTypographyPreset once for the whole book:
${TYPOGRAPHY_PRESETS.map((p) => `• "${p.name}" — ${p.description}`).join("\n")}

Choose the preset whose tone best fits this ${occasion} book and the ${styleConfig.label} style.
The chosen fonts are applied to ALL heading/body/caption text across every spread — this is the book's visual signature.
Text colors automatically adapt: dark text on light paper spreads, light text on dark-background spreads.

SPINE COLOR RULES:
• Choose a color that complements the cover photo and the book's dominant palette
• Navy/dark: #1a2744 (sophisticated), #1c1c2e (moody), #0d1b2a (deep ocean)
• Earth/warm: #c4962a (gold), #8b4513 (walnut), #3d2b1f (espresso)
• Neutral: #3a3d47 (slate), #1a1c22 (charcoal), #2e2e2e (graphite)
• For weddings, blush, or florals: #5c3a4a (burgundy rose), #7a4f3a (terracotta)
• Omit to keep warm gold default (#c4962a)`;

  const response = await client.messages.create({
    model: AI_MODEL,
    max_tokens: 4096,
    system: `${persona} You MUST call the design_photobook tool with your complete answer.`,
    tools: [buildDesignTool()],
    tool_choice: { type: "auto" },
    messages: [{ role: "user", content: prompt }],
  });

  const defaultPreset = TYPOGRAPHY_PRESETS[0].name;

  // Path 1: model called the tool — input is already parsed JSON, no string parsing needed
  const toolBlock = response.content.find((b) => b.type === "tool_use");
  if (toolBlock?.type === "tool_use") {
    const result = toolBlock.input as { spreads: AISpreadDesign[]; bookTypographyPreset?: string; spineColor?: string };
    if (Array.isArray(result?.spreads) && result.spreads.length > 0) {
      return {
        spreads: result.spreads,
        bookTypographyPreset: result.bookTypographyPreset ?? defaultPreset,
        spineColor: result.spineColor,
      };
    }
  }

  // Path 2: model replied with text — extract JSON robustly
  const textBlock = response.content.find((b) => b.type === "text");
  const raw = textBlock?.type === "text" ? textBlock.text : "";
  const text = raw.replace(/```(?:json)?\n?/gi, "").trim();
  const parsed = extractBookJSON(text);

  if (!parsed || !Array.isArray(parsed.spreads) || parsed.spreads.length === 0) {
    console.error("[designBook] Could not parse response:", raw.slice(0, 400));
    throw new Error("AI returned no valid design. Please try again.");
  }

  return {
    spreads: parsed.spreads,
    bookTypographyPreset: parsed.bookTypographyPreset ?? defaultPreset,
    spineColor: parsed.spineColor,
  };
}

function extractBookJSON(text: string): { spreads: AISpreadDesign[]; bookTypographyPreset?: string; spineColor?: string } | null {
  // Strategy 1: direct parse
  try {
    const p = JSON.parse(text) as { spreads: AISpreadDesign[]; bookTypographyPreset?: string; spineColor?: string };
    if (Array.isArray(p?.spreads)) return p;
  } catch { /* try next */ }

  // Strategy 2: count braces to find the outermost JSON object
  const start = text.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}") {
      depth--;
      if (depth === 0) {
        try {
          const p = JSON.parse(text.slice(start, i + 1)) as { spreads: AISpreadDesign[]; bookTypographyPreset?: string; spineColor?: string };
          if (Array.isArray(p?.spreads)) return p;
        } catch { /* fall through */ }
        break;
      }
    }
  }
  return null;
}
