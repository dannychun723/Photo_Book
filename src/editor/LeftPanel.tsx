import { useEffect, useState } from "react";
import { nanoid } from "nanoid";
import { db, type BookTemplate } from "../db/db";
import { applyBookTemplateToProject } from "../db/bookTemplates";
import { hasApiKey, saveApiKey, clearApiKey, getClient, AI_MODEL } from "../ai/client";
import { runAIDesign, type AIProgress } from "../ai/runAIDesign";
import { applyBookDesign, applyTemplateToSpread, setSpreadBorderDefault, updateSpread } from "../db/spreadOps";
import { toggleFavourite } from "../db/customTemplates";
import { TEMPLATES, templateCtx, customTemplateToLayoutTemplate, type LayoutTemplate } from "../layout/templates";
import { BOOK_DESIGNS, type BookDesignPreset } from "../layout/bookDesigns";
import { OCCASION_LABELS, type Occasion, type LayoutStyle } from "../ai/types";
import { useLiveQuery } from "dexie-react-hooks";
import { FILTER_LABELS, FILTER_ORDER } from "./filters";
import { FONT_OPTIONS } from "./fonts";
import type { BookSize, BorderStyle, Photo, PhotoFilter, Spread, SpreadBg, TextBlock, TextRole, ThemeId } from "../model/types";
// ─── Shared ───────────────────────────────────────────────────────────────────

// Curated luxury fonts — shown as "Popular" fallback when user has no favourites
const POPULAR_FONTS: { label: string; value: string }[] = [
  { label: "Playfair",      value: "'Playfair Display', Georgia, serif" },
  { label: "Cormorant",     value: "'Cormorant Garamond', Georgia, serif" },
  { label: "Cor. Upright",  value: "'Cormorant Upright', Georgia, serif" },
  { label: "EB Garamond",   value: "'EB Garamond', Georgia, serif" },
  { label: "Fraunces",      value: "Fraunces, Georgia, serif" },
  { label: "Baskervville",  value: "Baskervville, Georgia, serif" },
  { label: "DM Serif",      value: "'DM Serif Display', Georgia, serif" },
  { label: "Tenor Sans",    value: "'Tenor Sans', Arial, sans-serif" },
  { label: "Syne",          value: "Syne, Arial, sans-serif" },
  { label: "Urbanist",      value: "Urbanist, Arial, sans-serif" },
  { label: "Alex Brush",    value: "'Alex Brush', cursive" },
  { label: "Montserrat",    value: "Montserrat, Arial, sans-serif" },
];

const FAV_STORAGE_KEY = "pb_favourite_fonts";

// Background color presets for BG tab
const BG_PRESETS = [
  "#ffffff", "#fafafa", "#f8f4ef", "#f5e6c4",
  "#faeaeb", "#e4ede0", "#111318", "#1a1a1a",
  "#dedad4", "#e8e8e8", "#f3e4c2", "#e8e2ff",
];

// ─── SVG Icons (modern, clean) ────────────────────────────────────────────────

const IconAI = () => (
  <svg width="23" height="23" viewBox="0 0 17 17" fill="none">
    <path d="M8.5 2.5l1.4 3.5 3.5 1.5-3.5 1.5-1.4 3.5-1.4-3.5L3.6 7.5l3.5-1.5 1.4-3.5z" stroke="currentColor" strokeWidth="1" strokeLinejoin="round"/>
    <path d="M13 11.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z" stroke="currentColor" strokeWidth="0.8" strokeLinejoin="round"/>
  </svg>
);

const IconLayout = () => (
  <svg width="23" height="23" viewBox="0 0 17 17" fill="none">
    <rect x="1.5" y="1.5" width="6" height="14" rx="1.2" stroke="currentColor" strokeWidth="1"/>
    <rect x="9.5" y="1.5" width="6" height="6.5" rx="1.2" stroke="currentColor" strokeWidth="1"/>
    <rect x="9.5" y="9" width="6" height="6.5" rx="1.2" stroke="currentColor" strokeWidth="1"/>
  </svg>
);

const IconBorder = () => (
  <svg width="23" height="23" viewBox="0 0 17 17" fill="none">
    <rect x="2" y="2" width="13" height="13" rx="2" stroke="currentColor" strokeWidth="1"/>
    <rect x="4.5" y="4.5" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="0.8" strokeDasharray="2.5 2"/>
  </svg>
);

const IconText = () => (
  <svg width="23" height="23" viewBox="0 0 17 17" fill="none">
    <path d="M2.5 4.5h12M8.5 4.5v9" stroke="currentColor" strokeWidth="1" strokeLinecap="round"/>
    <path d="M5.5 13.5h6" stroke="currentColor" strokeWidth="1" strokeLinecap="round"/>
  </svg>
);

const IconBg = () => (
  <svg width="23" height="23" viewBox="0 0 17 17" fill="none">
    <rect x="1.5" y="2.5" width="14" height="10" rx="1.5" stroke="currentColor" strokeWidth="1"/>
    <path d="M1.5 9l4-3.5 3 3 2.5-2 5 4.5" stroke="currentColor" strokeWidth="0.9" strokeLinejoin="round" strokeLinecap="round"/>
    <path d="M5 15h7" stroke="currentColor" strokeWidth="1" strokeLinecap="round"/>
    <path d="M8.5 12.5v2" stroke="currentColor" strokeWidth="1" strokeLinecap="round"/>
  </svg>
);


const IconRotate = () => (
  <svg width="23" height="23" viewBox="0 0 17 17" fill="none">
    <path d="M14 8.5A5.5 5.5 0 1 1 8.5 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
    <path d="M8.5 1l3 2-3 2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

const IconTheme = () => (
  <svg width="23" height="23" viewBox="0 0 17 17" fill="none">
    <circle cx="8.5" cy="8.5" r="6.5" stroke="currentColor" strokeWidth="1.3"/>
    <circle cx="8.5" cy="8.5" r="2.5" stroke="currentColor" strokeWidth="1.3"/>
    <path d="M8.5 2v3M8.5 12v3M2 8.5h3M12 8.5h3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
  </svg>
);

const IconFilter = () => (
  <svg width="23" height="23" viewBox="0 0 17 17" fill="none">
    <circle cx="5.5" cy="6.5" r="2.5" stroke="currentColor" strokeWidth="1.3"/>
    <circle cx="11.5" cy="10.5" r="2.5" stroke="currentColor" strokeWidth="1.3"/>
    <path d="M8 6.5h7M2 10.5h7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
  </svg>
);

// ─── AI Design tab ────────────────────────────────────────────────────────────

const OCCASIONS: Occasion[] = ["wedding", "portrait", "travel", "family", "event", "newborn"];

// Maps book design category → AI layout style for the generate call
const CATEGORY_LAYOUT_STYLE: Record<BookDesignPreset["category"], LayoutStyle> = {
  editorial:    "editorial",
  documentary:  "editorial",
  portfolio:    "editorial",
  classic:      "gallery",
  portrait:     "gallery",
  modern:       "gallery",
  seasonal:     "gallery",
  wedding:      "storyteller",
  travel:       "storyteller",
  family:       "storyteller",
  pet:          "storyteller",
};

function autoSpreads(n: number) { return Math.max(1, Math.min(40, Math.ceil(n / 2.5))); }

interface AITabProps {
  projectId: string;
  size: BookSize;
  themeId: ThemeId;
}

function AITab({ projectId, size, themeId }: AITabProps) {
  const [occasion, setOccasion] = useState<Occasion>("wedding");
  const [brief, setBrief] = useState<string>(() => localStorage.getItem(`pb_ai_desc_${projectId}`) ?? "");
  const [selectedDesignId, setSelectedDesignId] = useState<string>(BOOK_DESIGNS[0]?.id ?? "");
  const [spreadCount, setSpreadCount] = useState<number | "auto">("auto");
  const [screen, setScreen] = useState<"key" | "setup" | "running" | "done" | "error">(
    hasApiKey() ? "setup" : "key",
  );
  const [keyDraft, setKeyDraft] = useState("");
  const [keyErr, setKeyErr] = useState("");

  // Reload brief from localStorage when switching to a different project
  useEffect(() => {
    setBrief(localStorage.getItem(`pb_ai_desc_${projectId}`) ?? "");
  }, [projectId]);
  const [progress, setProgress] = useState<AIProgress>({ phase: "analyzing" });
  const [errorMsg, setErrorMsg] = useState("");

  const photoCount = useLiveQuery(
    () => db.photos.where("projectId").equals(projectId).count(),
    [projectId], 0,
  ) ?? 0;

  const resolvedSpreads = Math.min(
    spreadCount === "auto" ? autoSpreads(photoCount) : spreadCount,
    40,
  );

  const handleSaveKey = () => {
    const k = keyDraft.trim();
    if (!k.startsWith("sk-ant-") || k.length < 20) {
      setKeyErr("Key should start with sk-ant- and be at least 20 chars.");
      return;
    }
    saveApiKey(k);
    setScreen("setup");
  };

  const handleGenerate = async () => {
    if (photoCount === 0) { setErrorMsg("Import photos first."); setScreen("error"); return; }
    // Persist brief before running in case of component remount on completion
    localStorage.setItem(`pb_ai_desc_${projectId}`, brief);
    setScreen("running");
    try {
      const selectedDesign = BOOK_DESIGNS.find((d) => d.id === selectedDesignId);
      const resolvedLayoutStyle: LayoutStyle = selectedDesign
        ? CATEGORY_LAYOUT_STYLE[selectedDesign.category]
        : "storyteller";
      await runAIDesign(
        projectId, occasion, resolvedSpreads, size, themeId,
        (p) => setProgress(p),
        resolvedLayoutStyle, undefined, 0, brief.trim() || undefined,
      );
      setScreen("done");
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
      setScreen("error");
    }
  };

  if (screen === "key") {
    return (
      <div className="flex flex-col gap-4 p-4">
        <p className="text-[12px] font-medium text-ink">Anthropic API key</p>
        <p className="text-[11px] text-ink-faint">
          Paste your key (sk-ant-…). It's saved locally in your browser only.
        </p>
        <input
          type="password"
          autoFocus
          value={keyDraft}
          onChange={(e) => { setKeyDraft(e.target.value); setKeyErr(""); }}
          onKeyDown={(e) => { if (e.key === "Enter") handleSaveKey(); }}
          placeholder="sk-ant-..."
          className="w-full rounded-lg border border-line bg-surface-0 px-3 py-2 font-mono text-[11px] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
        />
        {keyErr && <p className="text-[10px] text-danger">{keyErr}</p>}
        <button
          type="button"
          onClick={handleSaveKey}
          className="w-full rounded-lg bg-accent px-3 py-2 text-[12px] font-medium text-accent-ink"
        >
          Save key &amp; continue
        </button>
        <p className="text-[10px] text-ink-faint">Get your key at console.anthropic.com → API Keys.</p>
      </div>
    );
  }

  if (screen === "running") {
    const pct = progress.phase === "analyzing" && progress.totalPhotos
      ? Math.round(((progress.analyzed ?? 0) / progress.totalPhotos) * 100)
      : null;
    return (
      <div className="flex flex-col items-center gap-5 p-6 text-center">
        <div className="relative flex h-14 w-14 items-center justify-center rounded-full border border-accent/40 bg-accent/10">
          <span className="absolute inset-0 rounded-full bg-accent/20 animate-ping" style={{ animationDuration: "2s" }} />
          <span className="icon-twinkle relative text-accent">
            <IconAI />
          </span>
        </div>
        {progress.phase === "analyzing" && (
          <>
            <p className="text-[12px] font-medium text-ink">Analyzing photos…</p>
            <p className="text-[11px] text-ink-faint">{progress.analyzed ?? 0} / {progress.totalPhotos ?? "?"}</p>
            {pct !== null && (
              <div className="w-full overflow-hidden rounded-full bg-surface-3" style={{ height: 6 }}>
                <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${pct}%` }} />
              </div>
            )}
          </>
        )}
        {progress.phase === "designing" && (
          <p className="text-[12px] font-medium text-ink">Crafting your story…</p>
        )}
        {progress.phase === "writing" && (
          <p className="text-[12px] font-medium text-ink">Building your photobook…</p>
        )}
        <p className="text-[10px] text-ink-faint">This may take a minute for large photo sets.</p>
      </div>
    );
  }

  if (screen === "done") {
    return (
      <div className="flex flex-col items-center gap-4 p-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full border border-green-500/40 bg-green-500/10">
          <span className="text-2xl">✓</span>
        </div>
        <p className="text-[13px] font-medium text-ink">Photobook generated!</p>
        <p className="text-[11px] text-ink-faint">Your pages have been arranged. Edit them in the canvas.</p>
        <button
          type="button"
          onClick={() => setScreen("setup")}
          className="w-full rounded-lg border border-line px-3 py-2 text-[11px] text-ink-dim hover:bg-surface-2"
        >
          ↺ Generate again
        </button>
      </div>
    );
  }

  if (screen === "error") {
    return (
      <div className="flex flex-col gap-4 p-4">
        <div className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3">
          <p className="text-[11px] font-medium text-danger">Generation failed</p>
          <p className="mt-1 text-[10px] text-danger/80 whitespace-pre-wrap">{errorMsg}</p>
        </div>
        <button
          type="button"
          onClick={() => setScreen("setup")}
          className="w-full rounded-lg border border-line px-3 py-2 text-[11px] text-ink-dim hover:bg-surface-2"
        >
          Back
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex items-center justify-between rounded-lg bg-surface-2 px-3 py-2">
        <span className="text-[10px] text-ink-dim"><span className="text-green-400">✓</span> API key saved</span>
        <button
          type="button"
          onClick={() => { clearApiKey(); setScreen("key"); }}
          className="text-[10px] text-ink-faint hover:underline"
        >
          Change
        </button>
      </div>

      {photoCount === 0 && (
        <div className="rounded-lg border border-amber-700/40 bg-amber-900/20 px-3 py-2">
          <p className="text-[10px] text-amber-400">Add photos to the Photos tab first.</p>
        </div>
      )}

      <div>
        <p className="mb-1.5 text-[10px] font-medium text-ink-dim">Occasion</p>
        <div className="grid grid-cols-3 gap-1">
          {OCCASIONS.map((occ) => (
            <button
              key={occ}
              type="button"
              onClick={() => setOccasion(occ)}
              className={`flex items-center justify-center rounded-lg border px-1 py-2 text-center transition-colors ${
                occasion === occ
                  ? "border-accent bg-surface-2 text-ink"
                  : "border-line bg-surface-0 text-ink-faint hover:bg-surface-2"
              }`}
            >
              <span className="text-[10px] font-medium leading-tight">{OCCASION_LABELS[occ]}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-1 text-[10px] font-medium text-ink-dim">Brief <span className="font-normal text-ink-faint">(optional)</span></p>
        <textarea
          value={brief}
          onChange={(e) => {
            setBrief(e.target.value);
            localStorage.setItem(`pb_ai_desc_${projectId}`, e.target.value);
          }}
          placeholder="Mood, style, story…"
          rows={3}
          maxLength={1000}
          className="w-full resize-none rounded-lg border border-line bg-surface-0 px-3 py-2 text-[11px] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
        />
      </div>

      <div>
        <p className="mb-1 text-[10px] font-medium text-ink-dim">Style</p>
        <div className="overflow-hidden rounded-lg border border-line">
          {BOOK_DESIGNS.map((design) => {
            const active = selectedDesignId === design.id;
            return (
              <button
                key={design.id}
                type="button"
                onClick={() => setSelectedDesignId(design.id)}
                className={`flex w-full items-start gap-2 border-b border-line/40 px-2.5 py-2 text-left last:border-0 transition-colors ${
                  active ? "bg-surface-2" : "bg-surface-0 hover:bg-surface-1"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className={`text-[11px] font-medium ${active ? "text-ink" : "text-ink-dim"}`}>
                      {design.name}
                    </span>
                    <span className="shrink-0 rounded-full bg-surface-3 px-1.5 py-px text-[8px] text-ink-faint">
                      {DESIGN_CATEGORY_LABELS[design.category]}
                    </span>
                  </div>
                  <span className="line-clamp-1 text-[9px] leading-tight text-ink-faint">
                    {design.description}
                  </span>
                </div>
                {active && <span className="mt-0.5 shrink-0 text-[10px] text-accent">✓</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="mb-1 text-[10px] font-medium text-ink-dim">
          Pages <span className="font-normal text-ink-faint">({resolvedSpreads}{spreadCount === "auto" ? " auto" : ""})</span>
        </p>
        <div className="flex items-center gap-2">
          <input
            type="range" min={1} max={40} step={1}
            value={resolvedSpreads}
            onChange={(e) => setSpreadCount(parseInt(e.target.value))}
            className="flex-1 accent-[#a78bfa]"
          />
          <span className="w-6 text-center text-[12px] font-medium text-ink">{resolvedSpreads}</span>
          {spreadCount !== "auto" && (
            <button
              type="button"
              onClick={() => setSpreadCount("auto")}
              className="text-[10px] text-accent hover:underline"
            >
              Auto
            </button>
          )}
        </div>
      </div>

      <p className="text-[10px] text-ink-faint">
        ⚠ This replaces all current pages. Photos are not affected.
      </p>

      <button
        type="button"
        disabled={photoCount === 0}
        onClick={() => void handleGenerate()}
        className={`btn-shimmer w-full rounded-lg bg-accent bg-clip-padding px-3 py-2 text-[12px] font-medium text-accent-ink transition-transform duration-200 ease-[var(--ease-bounce)] enabled:hover:scale-[1.02] enabled:active:scale-95 disabled:opacity-40 ${photoCount === 0 ? "" : "shadow-[0_2px_10px_rgba(139,94,42,0.35)]"}`}
      >
        ✨ Generate photobook
      </button>
    </div>
  );
}

// ─── Layout tab ───────────────────────────────────────────────────────────────

type LayoutPageMode = "page" | "double";

// Always renders the full spread so every template shows its complete layout.
function TemplateSVG({ template, size }: { template: LayoutTemplate; size: BookSize }) {
  const ctx = templateCtx(size);
  const W = ctx.pageW * 2;
  const H = ctx.pageH;
  const frames = template.frames(ctx);
  const texts = template.texts?.(ctx) ?? [];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ display: "block" }}>
      <rect width={W} height={H} fill="#ffffff" rx={2} />
      <line x1={ctx.pageW} y1={0} x2={ctx.pageW} y2={H} stroke="rgba(0,0,0,0.06)" strokeWidth={1} />
      {frames.map((f, i) => (
        <rect key={i} x={f.x} y={f.y} width={f.width} height={f.height} fill="#e4e4e4" rx={2} />
      ))}
      {texts.map((t, i) => (
        <g key={`tx${i}`}>
          <rect x={t.x + t.width * 0.1} y={t.y + 1} width={t.width * 0.55} height={2.2} fill="#d0d0d0" rx={1} />
          <rect x={t.x + t.width * 0.2} y={t.y + 5} width={t.width * 0.38} height={1.8} fill="#d8d8d8" rx={1} />
        </g>
      ))}
    </svg>
  );
}

const LAYOUT_CATEGORY_LABELS: Record<string, string> = {
  all: "All", favourites: "Favourites", hero: "Hero", gallery: "Gallery", grid: "Grid",
  collage: "Collage", panorama: "Panoramic", mixed: "Mixed", text: "Text+Photo",
  custom: "My Templates",
};
const LAYOUT_CATEGORIES = ["all", "favourites", "custom", "hero", "gallery", "grid", "collage", "panorama", "mixed", "text"] as const;
type LayoutCategory = typeof LAYOUT_CATEGORIES[number];

function LayoutsTab({ activeSpreadId, size }: { activeSpreadId: string | null; size: BookSize }) {
  const [applying, setApplying] = useState<string | null>(null);
  const [mode, setMode] = useState<LayoutPageMode>("page");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<LayoutCategory>("all");

  // All templates come from the DB once seeded; fall back to static list while loading/empty
  // so the tab is never blank. useLiveQuery means library edits show up here instantly.
  const customTemplates = useLiveQuery(() => db.customTemplates.toArray());
  const allTemplates: LayoutTemplate[] =
    customTemplates && customTemplates.length > 0
      ? customTemplates.map(customTemplateToLayoutTemplate)
      : TEMPLATES;

  const favouriteIds = new Set((customTemplates ?? []).filter((t) => t.favourite).map((t) => t.id));

  const handleApply = async (templateId: string) => {
    if (!activeSpreadId || applying) return;
    setApplying(templateId);
    try {
      await applyTemplateToSpread(activeSpreadId, templateId, size);
    } finally {
      setApplying(null);
    }
  };

  const ctx = templateCtx(size);
  // Page = no frame physically crosses the gutter; Double = at least one frame does.
  // Both tabs show the full spread preview — previews are never clipped.
  const modeTemplates = allTemplates.filter((t) => {
    const frames = t.frames(ctx);
    const crossesGutter = frames.some((f) => f.x < ctx.pageW && f.x + f.width > ctx.pageW + 2);
    return mode === "double" ? crossesGutter : !crossesGutter;
  });

  // Canva-style search + category browse on top of the page/double-page split
  const templates = modeTemplates.filter((t) => {
    if (category === "favourites") return favouriteIds.has(t.id);
    const matchesCategory = category === "all" || t.category === category;
    const matchesSearch = search.trim() === "" || t.name.toLowerCase().includes(search.trim().toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const bySlots = new Map<number, LayoutTemplate[]>();
  for (const t of templates) {
    const group = bySlots.get(t.slots) ?? [];
    group.push(t);
    bySlots.set(t.slots, group);
  }
  const slotGroups = [...bySlots.entries()].sort(([a], [b]) => a - b);

  return (
    <div className="flex flex-col min-h-0">
      {/* Page / Double-page tabs */}
      {/* Page / Double-page tabs */}
      <div className="flex shrink-0 border-b border-line px-3">
        {(["page", "double"] as LayoutPageMode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`mr-4 border-b-2 -mb-px py-2.5 text-[11px] font-medium transition-colors ${
              mode === m ? "border-accent text-ink" : "border-transparent text-ink-faint hover:text-ink-dim"
            }`}
          >
            {m === "page" ? "Page" : "Double-page"}
          </button>
        ))}
      </div>

      {/* Search + category chips */}
      <div className="flex shrink-0 flex-col gap-2 border-b border-line px-3 py-2">
        <div className="relative">
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="5" cy="5" r="3.5"/><path d="M8.5 8.5l2 2" strokeLinecap="round"/>
          </svg>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search layouts…"
            className="w-full rounded-lg border border-line bg-surface-0 py-1.5 pl-7 pr-3 text-[11px] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[12px] text-ink-faint hover:text-ink"
            >✕</button>
          )}
        </div>
        <div className="flex gap-1 overflow-x-auto pb-0.5">
          {LAYOUT_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] transition-all duration-150 ease-[var(--ease-bounce)] hover:scale-110 active:scale-95 ${
                category === c
                  ? "bg-accent/15 text-accent"
                  : "text-ink-faint hover:text-ink-dim"
              }`}
            >
              {LAYOUT_CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 overflow-y-auto p-3">
        {!activeSpreadId && (
          <p className="text-center text-[11px] text-ink-faint py-4">Select a page to apply a layout.</p>
        )}
        {slotGroups.length === 0 && (
          <p className="text-center text-[11px] text-ink-faint py-4">
            {category === "favourites" ? "No favourites yet — star a layout to save it here." : `No layouts match "${search}".`}
          </p>
        )}
        {slotGroups.map(([slots, tpls]) => (
          <div key={slots}>
            <p className="mb-2 text-[10px] font-medium text-ink-faint">
              {slots} {slots === 1 ? "Photo" : "Photos"}
            </p>
            <div className="flex flex-col gap-2">
              {tpls.map((t) => {
                const isFav = favouriteIds.has(t.id);
                return (
                  <div key={t.id} className="group relative">
                    <button
                      type="button"
                      title={t.name}
                      disabled={!activeSpreadId || applying === t.id}
                      onClick={() => void handleApply(t.id)}
                      className={`w-full overflow-hidden rounded-lg border bg-white transition-all duration-200 ease-[var(--ease-bounce)] ${
                        activeSpreadId
                          ? "border-line hover:-translate-y-0.5 hover:border-accent hover:shadow-md active:scale-[0.98] active:translate-y-0 cursor-pointer"
                          : "border-line opacity-40 cursor-not-allowed"
                      }`}
                    >
                      <div
                        className="w-full"
                        style={{ aspectRatio: `${ctx.pageW * 2} / ${ctx.pageH}` }}
                      >
                        <TemplateSVG template={t} size={size} />
                      </div>
                      <p className="truncate px-1.5 pb-1.5 pt-1 text-[10px] text-ink-faint group-hover:text-ink-dim">
                        {t.name}
                      </p>
                    </button>
                    {/* Star toggle — only shown when templates are from the DB */}
                    {customTemplates && customTemplates.length > 0 && (
                      <button
                        type="button"
                        title={isFav ? "Remove from favourites" : "Add to favourites"}
                        onClick={(e) => { e.stopPropagation(); void toggleFavourite(t.id); }}
                        className={`absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded transition-all duration-150 ${
                          isFav
                            ? "text-amber-400 opacity-100"
                            : "text-ink-faint opacity-0 hover:text-amber-400 group-hover:opacity-100"
                        }`}
                      >
                        <svg width="11" height="11" viewBox="0 0 16 16" fill="none">
                          <path
                            d="M8 1L9.65 5.74L14.66 5.84L10.66 8.87L12.12 13.66L8 10.8L3.88 13.66L5.34 8.87L1.34 5.84L6.35 5.74Z"
                            fill={isFav ? "currentColor" : "none"}
                            stroke="currentColor"
                            strokeWidth={isFav ? 0 : 1.2}
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Border tab ───────────────────────────────────────────────────────────────

function BorderTab({ activeSpreadId, activeSpread }: { activeSpreadId: string | null; activeSpread: Spread | null }) {
  const options: { value: BorderStyle; label: string; desc: string }[] = [
    { value: "none",    label: "None",      desc: "Full bleed — photos touch edges" },
    { value: "white",   label: "White Mat", desc: "Classic gallery mat border" },
    { value: "keyline", label: "Keyline",   desc: "Subtle thin rule border" },
    { value: "soft",    label: "Soft Edge", desc: "Fade to white at frame edges" },
  ];
  const current = activeSpread?.borderDefault; // undefined = not explicitly set (theme default applies)

  return (
    <div className="flex flex-col gap-2 p-3">
      {!activeSpreadId && (
        <p className="text-center text-[11px] text-ink-faint py-4">Select a page to change border.</p>
      )}
      {current !== undefined && current !== "none" && activeSpreadId && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void setSpreadBorderDefault(activeSpreadId, "none")}
            className="text-[10px] text-ink-faint hover:text-ink"
          >↺ Reset to none</button>
        </div>
      )}
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          disabled={!activeSpreadId}
          onClick={() => activeSpreadId && void setSpreadBorderDefault(activeSpreadId, opt.value)}
          className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
            current === opt.value && activeSpreadId
              ? "border-accent bg-surface-2"
              : "border-line bg-surface-0 hover:bg-surface-1"
          } disabled:opacity-40 disabled:cursor-not-allowed`}
        >
          <span className="relative flex h-8 w-12 shrink-0 items-center justify-center rounded border border-line/60 bg-[#f0f0f0]">
            <span className={`absolute inset-[5px] rounded-sm bg-ink-faint/40 ${
              opt.value === "white"   ? "ring-[3px] ring-white" :
              opt.value === "keyline" ? "ring-[1px] ring-ink-faint/70" :
              opt.value === "soft"    ? "opacity-40" : ""
            }`} style={opt.value === "soft" ? { boxShadow: "inset 0 0 6px 3px white" } : undefined} />
          </span>
          <span className="flex flex-col gap-0.5">
            <span className={`text-[12px] font-medium ${current === opt.value && activeSpreadId ? "text-ink" : "text-ink-dim"}`}>
              {opt.label}
            </span>
            <span className="text-[10px] text-ink-faint">{opt.desc}</span>
          </span>
          {current === opt.value && activeSpreadId && (
            <span className="ml-auto shrink-0 text-[11px] text-accent">✓</span>
          )}
        </button>
      ))}
    </div>
  );
}

// ─── Text tab ─────────────────────────────────────────────────────────────────

type FontCategory = "all" | "serif" | "sans" | "script" | "display" | "mono";

const CATEGORY_LABELS: Record<FontCategory, string> = {
  all: "All", serif: "Serif", sans: "Sans", script: "Script", display: "Display", mono: "Mono",
};

type TextEffectFields = Partial<Pick<TextBlock,
  "shadowColor" | "shadowBlur" | "shadowOffsetX" | "shadowOffsetY" |
  "stroke" | "strokeWidth" | "letterSpacing" | "uppercase" | "textOpacity" | "textDecoration">>;

// Canva-style one-click effect chips — the free-text "AI Effect" box below covers
// anything more specific than these.
const EFFECT_PRESETS: { label: string; fields: TextEffectFields }[] = [
  { label: "None",       fields: {} },
  { label: "Lift",       fields: { shadowColor: "rgba(0,0,0,0.25)", shadowBlur: 18, shadowOffsetX: 0, shadowOffsetY: 10 } },
  { label: "Gold Foil",  fields: { shadowColor: "rgba(212,175,55,0.9)", shadowBlur: 14, shadowOffsetX: 0, shadowOffsetY: 0, stroke: "rgba(180,140,30,0.35)", strokeWidth: 0.5 } },
  { label: "Emboss",     fields: { shadowColor: "rgba(0,0,0,0.18)", shadowBlur: 2, shadowOffsetX: 1, shadowOffsetY: 1, stroke: "rgba(255,255,255,0.4)", strokeWidth: 0.6 } },
  { label: "Editorial",  fields: { letterSpacing: 10, uppercase: true } },
  { label: "Hairline",   fields: { stroke: "rgba(0,0,0,0.55)", strokeWidth: 0.5 } },
  { label: "Mist",       fields: { shadowColor: "rgba(0,0,0,0.16)", shadowBlur: 30, shadowOffsetX: 0, shadowOffsetY: 8 } },
  { label: "Noir",       fields: { shadowColor: "rgba(0,0,0,0.88)", shadowBlur: 0, shadowOffsetX: 3, shadowOffsetY: 3 } },
];

async function generateAITextEffect(description: string): Promise<TextEffectFields> {
  const client = getClient();
  const msg = await client.messages.create({
    model: AI_MODEL,
    max_tokens: 200,
    messages: [{
      role: "user",
      content: `You are a text-effects engine for a photobook design app. Convert this description into Konva.js Text node effect properties.

Available properties (all optional — only include what's needed):
• shadowColor — CSS color string (enables shadow when present)
• shadowBlur — 0 = hard edge, 6–10 = natural drop shadow, 15–25 = glow/haze
• shadowOffsetX — horizontal offset px (positive = right); 0 for pure glow
• shadowOffsetY — vertical offset px (positive = down); 0 for pure glow
• stroke — CSS color string (enables outline when present)
• strokeWidth — 0.5–1.5 = hairline, 2–3 = bold outline
• letterSpacing — 0 = normal, 4–8 = spaced, 10+ = ultra-wide editorial
• uppercase — true = ALL CAPS
• textDecoration — "underline" or "line-through" only
• textOpacity — 0–1 (omit unless opacity is specifically requested)

Description: "${description}"

Reply with ONLY a compact JSON object, nothing else. Examples:
"glowing cyan neon" → {"shadowColor":"rgba(0,230,180,0.9)","shadowBlur":22,"shadowOffsetX":0,"shadowOffsetY":0}
"retro bold stamp" → {"stroke":"#000000","strokeWidth":2.5,"uppercase":true,"letterSpacing":3}
"floating soft shadow" → {"shadowColor":"rgba(0,0,0,0.2)","shadowBlur":22,"shadowOffsetX":0,"shadowOffsetY":14}`
    }],
  });
  const text = (msg.content[0] as { type: string; text: string }).text.trim();
  const json = text.replace(/^```json?\s*/i, "").replace(/```\s*$/i, "").trim();
  return JSON.parse(json) as TextEffectFields;
}

function TextTab({
  projectId,
  activeSpreadId,
  activeSpread,
  size,
  selectedTextId,
}: {
  projectId: string;
  activeSpreadId: string | null;
  activeSpread: Spread | null;
  size: BookSize;
  selectedTextId: string | null;
}) {
  const selectedText = activeSpread?.texts.find((t) => t.id === selectedTextId) ?? null;

  const [adding, setAdding] = useState<TextRole | null>(null);
  const [selectedFont, setSelectedFont] = useState("'Playfair Display', Georgia, serif");
  const [fontSize, setFontSize] = useState(35);
  const [fontSearch, setFontSearch] = useState("");
  const [fontCategory, setFontCategory] = useState<FontCategory>("all");
  const [favourites, setFavourites] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(FAV_STORAGE_KEY) ?? "[]") as string[]; }
    catch { return []; }
  });

  const toggleFavourite = (value: string) => {
    setFavourites((prev) => {
      const next = prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value];
      localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  // Sync font/size from selected text block
  useEffect(() => {
    if (selectedText) {
      if (selectedText.fontFamily) setSelectedFont(selectedText.fontFamily);
      if (selectedText.fontSize) setFontSize(selectedText.fontSize);
    }
  }, [selectedText?.id]);  // only re-sync when selection changes, not on every field edit

  const filteredFonts = FONT_OPTIONS.filter((f) => {
    const matchesSearch = f.label.toLowerCase().includes(fontSearch.toLowerCase());
    const matchesCat = fontCategory === "all" || f.category === fontCategory;
    return matchesSearch && matchesCat;
  });

  const applyFont = async (fontValue: string) => {
    setSelectedFont(fontValue);
    void document.fonts.load(`16px ${fontValue}`);
    if (!activeSpreadId) return;
    if (selectedText) {
      const tid = selectedText.id;
      await updateSpread(activeSpreadId, (s) => ({
        ...s,
        texts: s.texts.map((t) => (t.id === tid ? { ...t, fontFamily: fontValue } : t)),
      }));
    }
  };

  const applyFontSize = async (sz: number) => {
    setFontSize(sz);
    if (!activeSpreadId) return;
    if (selectedText) {
      const tid = selectedText.id;
      await updateSpread(activeSpreadId, (s) => ({
        ...s,
        texts: s.texts.map((t) => (t.id === tid ? { ...t, fontSize: sz } : t)),
      }));
    }
  };

  const addTextBlock = async (role: TextRole) => {
    if (!activeSpreadId || adding) return;
    setAdding(role);
    try {
      const defaults: Record<TextRole, { text: string; y: number }> = {
        heading: { text: "Heading",   y: size.pageHeightMm * 0.08 },
        body:    { text: "Body text", y: size.pageHeightMm * 0.22 },
        caption: { text: "Caption",   y: size.pageHeightMm * 0.85 },
      };
      const { text, y } = defaults[role];
      await updateSpread(activeSpreadId, (s) => {
        const maxZ = s.texts.reduce((m, t) => Math.max(m, t.z), 0);
        const block: TextBlock = {
          id: crypto.randomUUID(),
          role,
          text,
          x: 10,
          y,
          width: size.pageWidthMm * 2 - 20,
          rotation: 0,
          z: maxZ + 1,
          align: "center",
          fontSize,
          fontFamily: selectedFont,
          fontColor: "#000000",
        };
        return { ...s, texts: [...s.texts, block] };
      });
    } finally {
      setAdding(null);
    }
  };

  const applyToAll = async () => {
    if (!activeSpreadId || !activeSpread) return;
    await updateSpread(activeSpreadId, (s) => ({
      ...s,
      texts: s.texts.map((t) => ({ ...t, fontFamily: selectedFont, fontSize })),
    }));
  };

  const [roleFonts, setRoleFonts] = useState<Record<TextRole, string>>({
    heading: "'Cormorant Garamond', Georgia, serif",
    body: "'EB Garamond', Georgia, serif",
    caption: "'EB Garamond', Georgia, serif",
  });
  const [roleSizes, setRoleSizes] = useState<Record<TextRole, number>>({
    heading: 36,
    body: 14,
    caption: 10,
  });

  const applyRoleFontToBook = async (role: TextRole, fontValue: string) => {
    setRoleFonts((prev) => ({ ...prev, [role]: fontValue }));
    const spreads = await db.spreads.where("projectId").equals(projectId).toArray();
    await Promise.all(
      spreads
        .filter((s) => s.texts.some((t) => t.role === role))
        .map((s) =>
          updateSpread(s.id, (spread) => ({
            ...spread,
            texts: spread.texts.map((t) =>
              t.role === role ? { ...t, fontFamily: fontValue } : t
            ),
          }))
        )
    );
  };

  const applyRoleSizeToBook = async (role: TextRole, size: number) => {
    setRoleSizes((prev) => ({ ...prev, [role]: size }));
    const spreads = await db.spreads.where("projectId").equals(projectId).toArray();
    await Promise.all(
      spreads
        .filter((s) => s.texts.some((t) => t.role === role))
        .map((s) =>
          updateSpread(s.id, (spread) => ({
            ...spread,
            texts: spread.texts.map((t) =>
              t.role === role ? { ...t, fontSize: size } : t
            ),
          }))
        )
    );
  };

  const [effectDesc, setEffectDesc] = useState("");
  const [effectLoading, setEffectLoading] = useState(false);
  const [effectError, setEffectError] = useState<string | null>(null);

  const clearTextEffects = async () => {
    if (!activeSpreadId || !selectedText) return;
    const tid = selectedText.id;
    await updateSpread(activeSpreadId, (s) => ({
      ...s,
      texts: s.texts.map((t) => {
        if (t.id !== tid) return t;
        const { shadowColor: _sc, shadowBlur: _sb, shadowOffsetX: _sx, shadowOffsetY: _sy,
                stroke: _st, strokeWidth: _sw, letterSpacing: _ls, uppercase: _uc,
                textOpacity: _to, textDecoration: _td, ...rest } = t;
        return rest as TextBlock;
      }),
    }));
  };

  // Canva-style one-click effect chips — instant, no API call. The freeform
  // AI effect box below still covers anything more specific.
  const applyEffectPreset = async (fields: TextEffectFields) => {
    if (!activeSpreadId || !selectedText) return;
    const tid = selectedText.id;
    await updateSpread(activeSpreadId, (s) => ({
      ...s,
      texts: s.texts.map((t) => {
        if (t.id !== tid) return t;
        const { shadowColor: _sc, shadowBlur: _sb, shadowOffsetX: _sx, shadowOffsetY: _sy,
                stroke: _st, strokeWidth: _sw, letterSpacing: _ls, uppercase: _uc,
                textOpacity: _to, textDecoration: _td, ...rest } = t;
        return { ...rest, ...fields } as TextBlock;
      }),
    }));
  };

  const applyAIEffect = async () => {
    if (!activeSpreadId || !selectedText || !effectDesc.trim()) return;
    setEffectLoading(true);
    setEffectError(null);
    try {
      const fields = await generateAITextEffect(effectDesc.trim());
      const tid = selectedText.id;
      await updateSpread(activeSpreadId, (s) => ({
        ...s,
        texts: s.texts.map((t) => (t.id === tid ? { ...t, ...fields } : t)),
      }));
    } catch (e) {
      setEffectError(e instanceof Error ? e.message : "Generation failed");
    } finally {
      setEffectLoading(false);
    }
  };

  const textTypes: { role: TextRole; label: string; desc: string }[] = [
    { role: "heading", label: "Heading",  desc: "Large title" },
    { role: "body",    label: "Body",     desc: "Paragraph" },
    { role: "caption", label: "Caption",  desc: "Small label" },
  ];

  return (
    <div className="flex flex-col">
      {/* ── Controls (sticky top) ── */}
      <div className="shrink-0 border-b border-line bg-surface-0 px-3 py-2.5">
        {!activeSpreadId && (
          <p className="mb-2 text-center text-[10px] text-ink-faint">Select a page to add text</p>
        )}
        {selectedText && (
          <p className="mb-2 rounded-md bg-accent/10 px-2 py-1 text-[10px] text-accent">
            Editing selected text — font changes apply instantly
          </p>
        )}

        {/* Apply to all */}
        {activeSpread && activeSpread.texts.length > 0 && (
          <button
            type="button"
            onClick={() => void applyToAll()}
            className="mb-2 w-full rounded-lg border border-line py-1.5 text-[10px] text-ink-dim transition-colors hover:bg-surface-2"
          >
            Apply to all
          </button>
        )}

        {/* Heading / Body / Caption */}
        <div className="mb-2 flex gap-1.5">
          {textTypes.map(({ role, label }) => (
            <button
              key={role}
              type="button"
              disabled={!activeSpreadId || adding !== null}
              onClick={() => void addTextBlock(role)}
              className={`flex-1 rounded-lg border border-line py-1.5 text-center transition-colors hover:bg-surface-2 disabled:opacity-40 ${
                role === "heading" ? "text-[12px] font-bold text-ink-dim" :
                role === "body"    ? "text-[11px] text-ink-dim" :
                                     "text-[9px] text-ink-faint"
              }`}
            >
              {label}
              {adding === role && "…"}
            </button>
          ))}
        </div>

        {/* Size slider */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-ink-faint shrink-0">Size</span>
          <input
            type="range" min={8} max={72} step={1} value={fontSize}
            onChange={(e) => void applyFontSize(Number(e.target.value))}
            className="flex-1 accent-[#a78bfa]"
          />
          <span className="w-8 text-right text-[11px] tabular-nums text-ink-faint shrink-0">{fontSize}pt</span>
        </div>
      </div>

      {/* ── Typography — per-role font selectors, applied book-wide ── */}
      <div className="shrink-0 border-b border-line px-3 py-2.5">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[9px] font-semibold uppercase tracking-wider text-ink-faint">Typography</p>
          <span className="text-[9px] text-ink-faint">Applies to whole book</span>
        </div>
        <div className="flex flex-col gap-2">
          {(["heading", "body", "caption"] as const).map((role) => (
            <div key={role} className="flex items-center gap-2">
              <span className="w-12 shrink-0 text-[9px] font-semibold uppercase tracking-wider text-ink-faint capitalize">{role}</span>
              <select
                value={roleFonts[role]}
                onChange={(e) => void applyRoleFontToBook(role, e.target.value)}
                className="min-w-0 flex-1 rounded-md border border-line bg-surface-0 px-1.5 py-1 text-[11px] text-ink outline-none focus:border-accent/60"
                style={{ fontFamily: roleFonts[role] }}
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>{f.label}</option>
                ))}
              </select>
              <input
                type="number"
                min={6}
                max={120}
                value={roleSizes[role]}
                onChange={(e) => void applyRoleSizeToBook(role, Math.max(6, Math.min(120, Number(e.target.value))))}
                className="w-12 shrink-0 rounded-md border border-line bg-surface-0 px-1.5 py-1 text-center text-[11px] text-ink outline-none focus:border-accent/60"
                title="Font size (pt)"
              />
            </div>
          ))}
        </div>
      </div>

      {/* ── Font browser ── */}
      <div className="flex shrink-0 flex-col gap-2 border-b border-line px-3 py-2">
        {/* Favourites / Popular pills */}
        {(() => {
          const isFavSection = favourites.length > 0;
          const pills = isFavSection
            ? favourites.map((v) => ({ label: POPULAR_FONTS.find((p) => p.value === v)?.label ?? v.split(",")[0].replace(/['"]/g, "").trim(), value: v }))
            : POPULAR_FONTS;
          return (
            <>
              <p className="text-[9px] font-semibold uppercase tracking-wider text-ink-faint">
                {isFavSection ? "Favourites" : "Popular"}
              </p>
              <div className="flex flex-wrap gap-1">
                {pills.map(({ label, value }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => void applyFont(value)}
                    title={label}
                    className={`rounded-full border px-2 py-0.5 text-[11px] transition-colors ${
                      selectedFont === value
                        ? "border-accent bg-accent/10 text-ink"
                        : "border-line text-ink-faint hover:border-surface-3 hover:text-ink-dim"
                    }`}
                    style={{ fontFamily: value }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          );
        })()}

        {/* Search */}
        <div className="relative">
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="5" cy="5" r="3.5"/><path d="M8.5 8.5l2 2" strokeLinecap="round"/>
          </svg>
          <input
            type="text"
            value={fontSearch}
            onChange={(e) => setFontSearch(e.target.value)}
            placeholder="Search fonts…"
            className="w-full rounded-lg border border-line bg-surface-0 py-1.5 pl-7 pr-3 text-[11px] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
          />
          {fontSearch && (
            <button
              type="button"
              onClick={() => setFontSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[12px] text-ink-faint hover:text-ink"
            >✕</button>
          )}
        </div>

        {/* Category filter */}
        <div className="flex gap-1 overflow-x-auto pb-0.5">
          {(["all", "serif", "sans", "script", "display", "mono"] as FontCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFontCategory(cat)}
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] transition-all duration-150 ease-[var(--ease-bounce)] hover:scale-110 active:scale-95 ${
                fontCategory === cat
                  ? "bg-accent/15 text-accent"
                  : "text-ink-faint hover:text-ink-dim"
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable font list */}
      <div className="min-h-0 overflow-y-auto">
        {filteredFonts.length === 0 ? (
          <p className="py-6 text-center text-[11px] text-ink-faint">No fonts match "{fontSearch}"</p>
        ) : (
          filteredFonts.map((f) => {
            const isSelected = selectedFont === f.value;
            const isFav = favourites.includes(f.value);
            return (
              <div
                key={f.value}
                className={`group flex items-center border-b border-line/40 transition-colors ${
                  isSelected ? "bg-accent/10 border-l-2 border-l-accent" : "hover:bg-surface-2"
                }`}
              >
                <button
                  type="button"
                  onClick={() => void applyFont(f.value)}
                  className="flex flex-1 items-center px-3 py-2.5 text-left"
                >
                  <span
                    className="flex-1 truncate text-[16px] leading-tight text-ink"
                    style={{ fontFamily: f.value }}
                  >
                    {f.label}
                  </span>
                  {isSelected && <span className="ml-2 shrink-0 text-[10px] text-accent">✓</span>}
                </button>
                <button
                  type="button"
                  title={isFav ? "Remove from favourites" : "Add to favourites"}
                  onClick={() => toggleFavourite(f.value)}
                  className={`mr-2 shrink-0 transition-all duration-150 ${
                    isFav
                      ? "text-amber-400 opacity-100"
                      : "text-ink-faint opacity-0 hover:text-amber-400 group-hover:opacity-100"
                  }`}
                >
                  <svg width="13" height="13" viewBox="0 0 14 14" fill={isFav ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
                    <polygon points="7,1 8.9,5.1 13.4,5.5 10.1,8.4 11.1,12.8 7,10.4 2.9,12.8 3.9,8.4 0.6,5.5 5.1,5.1" />
                  </svg>
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* ── Quick Effects — Canva-style one-click presets, no API call ── */}
      <div className="shrink-0 border-t border-line px-3 py-2.5">
        <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-ink-faint">Quick Effects</p>
        <div className="flex flex-wrap gap-1.5">
          {EFFECT_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={!selectedText}
              onClick={() => void applyEffectPreset(preset.fields)}
              className="rounded-full border border-line px-2.5 py-1 text-[10px] text-ink-dim transition-all duration-150 ease-[var(--ease-bounce)] enabled:hover:scale-110 enabled:hover:border-accent/60 enabled:hover:bg-surface-2 enabled:active:scale-95 disabled:opacity-40"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── AI Text Effects ── */}
      <div className="sticky bottom-0 border-t border-line bg-surface-0 px-3 py-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[9px] font-semibold uppercase tracking-wider text-ink-faint">AI Effect</p>
          {selectedText && (
            <button
              type="button"
              onClick={() => void clearTextEffects()}
              className="text-[9px] text-ink-faint transition-colors hover:text-ink-dim"
            >
              Clear
            </button>
          )}
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={effectDesc}
            onChange={(e) => setEffectDesc(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void applyAIEffect(); }}
            disabled={!selectedText || effectLoading}
            placeholder={selectedText ? "e.g. glowing gold neon outline…" : "Select a text block first"}
            className="min-w-0 flex-1 rounded-lg border border-line bg-surface-0 px-2.5 py-1.5 text-[11px] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none disabled:opacity-40"
          />
          <button
            type="button"
            disabled={!selectedText || !effectDesc.trim() || effectLoading}
            onClick={() => void applyAIEffect()}
            className="shrink-0 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-35"
          >
            {effectLoading ? "…" : "✦"}
          </button>
        </div>
        {effectError && (
          <p className="mt-1.5 text-[10px] text-red-400">{effectError}</p>
        )}
      </div>
    </div>
  );
}

// ─── Background tab ───────────────────────────────────────────────────────────

function BGTab({
  activeSpreadId,
  activeSpread,
  photos,
  size,
}: {
  activeSpreadId: string | null;
  activeSpread: Spread | null;
  photos: Photo[];
  size: BookSize;
}) {
  const [mode, setMode] = useState<"solid" | "gradient" | "photo">("solid");
  const [colorA, setColorA] = useState("#ffffff");
  const [colorB, setColorB] = useState("#f3e4c2");
  // Eagerly load thumbnails for all photos (small grid — no IntersectionObserver needed)
  const [thumbUrls, setThumbUrls] = useState<Map<string, string>>(new Map());

  const currentBg = activeSpread?.bg;
  const bgLayers = activeSpread?.bgLayers ?? [];

  const spreadW = size.pageWidthMm * 2;
  const spreadH = size.pageHeightMm;

  // Compute auto cover+10% padded dimensions in mm — mirrors the canvas/export algorithm
  const getAutoDims = (photoId: string) => {
    const photo = photos.find((p) => p.id === photoId);
    if (!photo) return null;
    const imgAspect = photo.width / photo.height;
    const canvasAspect = spreadW / spreadH;
    let autoW: number, autoH: number;
    if (imgAspect > canvasAspect) { autoH = spreadH; autoW = imgAspect * spreadH; }
    else { autoW = spreadW; autoH = spreadW / imgAspect; }
    const minW = spreadW * 1.1, minH = spreadH * 1.1;
    if (autoW < minW || autoH < minH) {
      const bump = Math.max(minW / autoW, minH / autoH);
      autoW *= bump; autoH *= bump;
    }
    return { autoW, autoH };
  };
  const currentBgColor = currentBg?.color ?? activeSpread?.background ?? "#ffffff";

  // Sync mode tab when the active spread's bg type changes
  useEffect(() => {
    if (currentBg?.type === "gradient") setMode("gradient");
    else if (currentBg?.type === "photo" || bgLayers.length > 0) setMode("photo");
  }, [currentBg?.type, bgLayers.length]);

  // Eagerly load thumbnails for all project photos
  useEffect(() => {
    if (photos.length === 0) return;
    let cancelled = false;
    const revoke: string[] = [];
    const loaded = new Map<string, string>();
    void Promise.all(
      photos.map(async (photo) => {
        const blobs = await db.photoBlobs.get(photo.id);
        if (blobs?.thumb && !cancelled) {
          const url = URL.createObjectURL(blobs.thumb);
          revoke.push(url);
          loaded.set(photo.id, url);
        }
      }),
    ).then(() => { if (!cancelled) setThumbUrls(new Map(loaded)); });
    return () => {
      cancelled = true;
      revoke.forEach((u) => URL.revokeObjectURL(u));
    };
  // Re-run when photo list changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos.length, photos[0]?.id]);

  const setBg = async (bg: SpreadBg | undefined) => {
    if (!activeSpreadId) return;
    await updateSpread(activeSpreadId, (s) => ({ ...s, bg }));
  };

  const toggleBgLayer = async (photo: Photo) => {
    if (!activeSpreadId) return;
    const isActive = bgLayers.some((l) => l.photoId === photo.id);
    if (isActive) {
      await updateSpread(activeSpreadId, (s) => ({
        ...s, bgLayers: (s.bgLayers ?? []).filter((l) => l.photoId !== photo.id),
      }));
    } else {
      await updateSpread(activeSpreadId, (s) => ({
        ...s, bgLayers: [...(s.bgLayers ?? []), { id: nanoid(), photoId: photo.id, opacity: 0.85 }],
      }));
    }
  };

  const updateLayerOpacity = async (layerId: string, opacity: number) => {
    if (!activeSpreadId) return;
    await updateSpread(activeSpreadId, (s) => ({
      ...s, bgLayers: (s.bgLayers ?? []).map((l) => l.id === layerId ? { ...l, opacity } : l),
    }));
  };

  const removeLayer = async (layerId: string) => {
    if (!activeSpreadId) return;
    await updateSpread(activeSpreadId, (s) => ({
      ...s, bgLayers: (s.bgLayers ?? []).filter((l) => l.id !== layerId),
    }));
  };

  const hasAnyBg = !!(activeSpread?.bg || bgLayers.length > 0);

  return (
    <div className="flex flex-col gap-3 p-3">
      {!activeSpreadId && (
        <p className="text-center text-[11px] text-ink-faint py-4">Select a page to change background.</p>
      )}

      {/* Mode selector */}
      <div className="flex overflow-hidden rounded-lg border border-line">
        {(["solid", "gradient", "photo"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`flex-1 py-1.5 text-[11px] transition-colors ${
              mode === m ? "bg-surface-2 text-ink" : "text-ink-faint hover:bg-surface-1"
            }`}
          >
            {m === "solid" ? "Solid" : m === "gradient" ? "Gradient" : "Photo"}
          </button>
        ))}
      </div>

      {mode === "solid" && (
        <div className="flex flex-col gap-2">
          <p className="text-[10px] text-ink-faint">Current: <span style={{ color: currentBgColor }}>■</span> {currentBgColor}</p>
          <div className="grid grid-cols-6 gap-1.5">
            {BG_PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                disabled={!activeSpreadId}
                onClick={() => void setBg({ type: "solid", color: c })}
                className="relative h-8 w-8 rounded-md border border-line/60 transition-transform hover:scale-110 disabled:opacity-40"
                style={{ background: c }}
                title={c}
              >
                {currentBgColor === c && (
                  <span className="absolute inset-0 flex items-center justify-center text-[10px]">
                    {c === "#111318" || c === "#1a1a1a" ? (
                      <span className="text-white">✓</span>
                    ) : (
                      <span className="text-black/60">✓</span>
                    )}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={colorA}
              onChange={(e) => setColorA(e.target.value)}
              className="h-8 w-8 cursor-pointer rounded border border-line bg-transparent"
            />
            <input
              type="text"
              value={colorA}
              onChange={(e) => setColorA(e.target.value)}
              placeholder="#ffffff"
              className="flex-1 rounded-lg border border-line bg-surface-0 px-2 py-1.5 font-mono text-[11px] text-ink focus:border-accent focus:outline-none"
            />
            <button
              type="button"
              disabled={!activeSpreadId}
              onClick={() => void setBg({ type: "solid", color: colorA })}
              className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] text-ink-dim transition-colors hover:bg-surface-2 disabled:opacity-40"
            >
              Set
            </button>
          </div>
        </div>
      )}

      {mode === "gradient" && (
        <div className="flex flex-col gap-3">
          <div
            className="h-12 w-full rounded-lg border border-line/60"
            style={{ background: `linear-gradient(to bottom, ${colorA}, ${colorB})` }}
          />
          <div className="flex items-center gap-2">
            <input type="color" value={colorA} onChange={(e) => setColorA(e.target.value)}
              className="h-8 w-8 cursor-pointer rounded border border-line" />
            <span className="text-[10px] text-ink-faint">Top</span>
            <span className="flex-1 text-center text-[14px] text-ink-faint">→</span>
            <span className="text-[10px] text-ink-faint">Bottom</span>
            <input type="color" value={colorB} onChange={(e) => setColorB(e.target.value)}
              className="h-8 w-8 cursor-pointer rounded border border-line" />
          </div>
          <button
            type="button"
            disabled={!activeSpreadId}
            onClick={() => void setBg({ type: "gradient", color: colorA, colorB })}
            className="w-full rounded-lg bg-accent/10 border border-accent/40 px-3 py-2 text-[12px] text-accent transition-colors hover:bg-accent/20 disabled:opacity-40"
          >
            Apply gradient
          </button>
        </div>
      )}

      {mode === "photo" && (
        <div className="flex flex-col gap-3">
          {/* ── Active layers ── */}
          {(currentBg?.type === "photo" || bgLayers.length > 0) && (
            <div className="flex flex-col gap-2">
              <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-faint">Active layers</p>

              {/* Primary BG photo */}
              {currentBg?.type === "photo" && currentBg.photoId && (() => {
                const dims = getAutoDims(currentBg.photoId);
                if (!dims) return null;
                const { autoW, autoH } = dims;
                const effectiveW = currentBg.w ?? autoW;
                const effectiveH = currentBg.h ?? autoH;
                const extraW = effectiveW - spreadW;
                const extraH = effectiveH - spreadH;
                const sizeVal = Math.round(effectiveW / autoW * 100);
                const horizVal = extraW > 0 && currentBg.x !== undefined
                  ? Math.round(Math.min(100, Math.max(0, -currentBg.x / extraW * 100))) : 50;
                const vertVal = extraH > 0 && currentBg.y !== undefined
                  ? Math.round(Math.min(100, Math.max(0, -currentBg.y / extraH * 100))) : 50;
                return (
                  <div className="overflow-hidden rounded-xl border border-line/60 bg-surface-0 shadow-sm">
                    <div className="flex items-center gap-2.5 p-2.5">
                      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg">
                        {thumbUrls.get(currentBg.photoId)
                          ? <img src={thumbUrls.get(currentBg.photoId)} alt="" className="h-full w-full object-cover" draggable={false} />
                          : <div className="h-full w-full bg-surface-2" />
                        }
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-[11px] font-medium text-ink">Background</span>
                        <span className="text-[10px] tabular-nums text-ink-faint">
                          {Math.round((currentBg.opacity ?? 1) * 100)}% opacity
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void setBg(undefined)}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] text-ink-faint transition-colors hover:bg-danger/10 hover:text-danger"
                        title="Remove background"
                      >
                        ✕
                      </button>
                    </div>
                    {/* Opacity */}
                    <div className="border-t border-line/30 px-3 py-2">
                      <p className="mb-1 text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-faint">Opacity</p>
                      <input type="range" min={10} max={100} step={1}
                        value={Math.round((currentBg.opacity ?? 1) * 100)}
                        onChange={(e) => {
                          if (!activeSpreadId) return;
                          void updateSpread(activeSpreadId, (s) => ({
                            ...s, bg: s.bg ? { ...s.bg, opacity: Number(e.target.value) / 100 } : s.bg,
                          }));
                        }}
                        className="w-full cursor-pointer accent-[#a78bfa]" style={{ height: 4 }}
                      />
                    </div>
                    {/* Size */}
                    <div className="border-t border-line/30 px-3 py-2">
                      <div className="mb-1 flex items-center justify-between">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-faint">Size</p>
                        <span className="text-[9px] tabular-nums text-ink-faint">{sizeVal}%</span>
                      </div>
                      <input type="range" min={10} max={200} step={5}
                        value={sizeVal}
                        onChange={(e) => {
                          if (!activeSpreadId) return;
                          const pct = Number(e.target.value) / 100;
                          const newW = autoW * pct;
                          const newH = autoH * pct;
                          const curX = currentBg.x ?? (spreadW - effectiveW) / 2;
                          const curY = currentBg.y ?? (spreadH - effectiveH) / 2;
                          const fx = (spreadW / 2 - curX) / effectiveW;
                          const fy = (spreadH / 2 - curY) / effectiveH;
                          void updateSpread(activeSpreadId, (s) => ({
                            ...s, bg: s.bg ? {
                              ...s.bg, w: newW, h: newH,
                              x: spreadW / 2 - fx * newW,
                              y: spreadH / 2 - fy * newH,
                            } : s.bg,
                          }));
                        }}
                        className="w-full cursor-pointer accent-[#a78bfa]" style={{ height: 4 }}
                      />
                    </div>
                    {/* Vertical */}
                    <div className="border-t border-line/30 px-3 py-2">
                      <div className="mb-1 flex items-center justify-between">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-faint">Vertical</p>
                        <span className="text-[9px] text-ink-faint">Top · Bottom</span>
                      </div>
                      <input type="range" min={0} max={100} step={1}
                        value={vertVal}
                        onChange={(e) => {
                          if (!activeSpreadId) return;
                          const val = Number(e.target.value);
                          void updateSpread(activeSpreadId, (s) => ({
                            ...s, bg: s.bg ? {
                              ...s.bg,
                              w: s.bg.w ?? autoW,
                              h: s.bg.h ?? autoH,
                              y: -extraH * (val / 100),
                            } : s.bg,
                          }));
                        }}
                        className="w-full cursor-pointer accent-[#a78bfa]" style={{ height: 4 }}
                      />
                    </div>
                    {/* Horizontal */}
                    <div className="border-t border-line/30 px-3 py-2">
                      <div className="mb-1 flex items-center justify-between">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-faint">Horizontal</p>
                        <span className="text-[9px] text-ink-faint">Left · Right</span>
                      </div>
                      <input type="range" min={0} max={100} step={1}
                        value={horizVal}
                        onChange={(e) => {
                          if (!activeSpreadId) return;
                          const val = Number(e.target.value);
                          void updateSpread(activeSpreadId, (s) => ({
                            ...s, bg: s.bg ? {
                              ...s.bg,
                              w: s.bg.w ?? autoW,
                              h: s.bg.h ?? autoH,
                              x: -extraW * (val / 100),
                            } : s.bg,
                          }));
                        }}
                        className="w-full cursor-pointer accent-[#a78bfa]" style={{ height: 4 }}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Extra bgLayers */}
              {bgLayers.map((layer) => {
                const ld = getAutoDims(layer.photoId);
                const lAutoW = ld?.autoW ?? spreadW;
                const lAutoH = ld?.autoH ?? spreadH;
                const lEffW = layer.w ?? lAutoW;
                const lEffH = layer.h ?? lAutoH;
                const lExtraW = lEffW - spreadW;
                const lExtraH = lEffH - spreadH;
                const lSizeVal = Math.round(lEffW / lAutoW * 100);
                const lHorizVal = lExtraW > 0 && layer.x !== undefined
                  ? Math.round(Math.min(100, Math.max(0, -layer.x / lExtraW * 100))) : 50;
                const lVertVal = lExtraH > 0 && layer.y !== undefined
                  ? Math.round(Math.min(100, Math.max(0, -layer.y / lExtraH * 100))) : 50;
                return (
                  <div key={layer.id} className="overflow-hidden rounded-xl border border-line/60 bg-surface-0 shadow-sm">
                    <div className="flex items-center gap-2.5 p-2.5">
                      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg">
                        {thumbUrls.get(layer.photoId)
                          ? <img src={thumbUrls.get(layer.photoId)} alt="" className="h-full w-full object-cover" draggable={false} />
                          : <div className="h-full w-full bg-surface-2" />
                        }
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-[11px] font-medium text-ink">Layer</span>
                        <span className="text-[10px] tabular-nums text-ink-faint">
                          {Math.round((layer.opacity ?? 0.85) * 100)}% brightness
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void removeLayer(layer.id)}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] text-ink-faint transition-colors hover:bg-danger/10 hover:text-danger"
                        title="Remove layer"
                      >
                        ✕
                      </button>
                    </div>
                    {/* Brightness */}
                    <div className="border-t border-line/30 px-3 py-2">
                      <p className="mb-1 text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-faint">Brightness</p>
                      <input type="range" min={10} max={100} step={1}
                        value={Math.round((layer.opacity ?? 0.85) * 100)}
                        onChange={(e) => void updateLayerOpacity(layer.id, Number(e.target.value) / 100)}
                        className="w-full cursor-pointer accent-[#a78bfa]" style={{ height: 4 }}
                      />
                    </div>
                    {/* Size */}
                    <div className="border-t border-line/30 px-3 py-2">
                      <div className="mb-1 flex items-center justify-between">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-faint">Size</p>
                        <span className="text-[9px] tabular-nums text-ink-faint">{lSizeVal}%</span>
                      </div>
                      <input type="range" min={10} max={200} step={5}
                        value={lSizeVal}
                        onChange={(e) => {
                          if (!activeSpreadId) return;
                          const pct = Number(e.target.value) / 100;
                          const newW = lAutoW * pct;
                          const newH = lAutoH * pct;
                          const curX = layer.x ?? (spreadW - lEffW) / 2;
                          const curY = layer.y ?? (spreadH - lEffH) / 2;
                          const fx = (spreadW / 2 - curX) / lEffW;
                          const fy = (spreadH / 2 - curY) / lEffH;
                          void updateSpread(activeSpreadId, (s) => ({
                            ...s, bgLayers: (s.bgLayers ?? []).map((l) =>
                              l.id === layer.id ? {
                                ...l, w: newW, h: newH,
                                x: spreadW / 2 - fx * newW,
                                y: spreadH / 2 - fy * newH,
                              } : l
                            ),
                          }));
                        }}
                        className="w-full cursor-pointer accent-[#a78bfa]" style={{ height: 4 }}
                      />
                    </div>
                    {/* Vertical */}
                    <div className="border-t border-line/30 px-3 py-2">
                      <div className="mb-1 flex items-center justify-between">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-faint">Vertical</p>
                        <span className="text-[9px] text-ink-faint">Top · Bottom</span>
                      </div>
                      <input type="range" min={0} max={100} step={1}
                        value={lVertVal}
                        onChange={(e) => {
                          if (!activeSpreadId) return;
                          const val = Number(e.target.value);
                          void updateSpread(activeSpreadId, (s) => ({
                            ...s, bgLayers: (s.bgLayers ?? []).map((l) =>
                              l.id === layer.id ? {
                                ...l,
                                w: l.w ?? lAutoW,
                                h: l.h ?? lAutoH,
                                y: -lExtraH * (val / 100),
                              } : l
                            ),
                          }));
                        }}
                        className="w-full cursor-pointer accent-[#a78bfa]" style={{ height: 4 }}
                      />
                    </div>
                    {/* Horizontal */}
                    <div className="border-t border-line/30 px-3 py-2">
                      <div className="mb-1 flex items-center justify-between">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-ink-faint">Horizontal</p>
                        <span className="text-[9px] text-ink-faint">Left · Right</span>
                      </div>
                      <input type="range" min={0} max={100} step={1}
                        value={lHorizVal}
                        onChange={(e) => {
                          if (!activeSpreadId) return;
                          const val = Number(e.target.value);
                          void updateSpread(activeSpreadId, (s) => ({
                            ...s, bgLayers: (s.bgLayers ?? []).map((l) =>
                              l.id === layer.id ? {
                                ...l,
                                w: l.w ?? lAutoW,
                                h: l.h ?? lAutoH,
                                x: -lExtraW * (val / 100),
                              } : l
                            ),
                          }));
                        }}
                        className="w-full cursor-pointer accent-[#a78bfa]" style={{ height: 4 }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ── Photo grid ── */}
          {photos.length === 0 ? (
            <p className="text-center text-[11px] text-ink-faint py-4">Add photos first in the Photos tab.</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              <p className="text-[10px] text-ink-faint">Click to add/remove as a background layer. Click photo on canvas to drag or resize.</p>
              <div className="grid grid-cols-3 gap-1.5">
                {photos.map((photo) => {
                  const inLayer = bgLayers.some((l) => l.photoId === photo.id);
                  const isPrimary = currentBg?.type === "photo" && currentBg.photoId === photo.id;
                  const isActive = inLayer || isPrimary;
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      disabled={!activeSpreadId || isPrimary}
                      onClick={() => void toggleBgLayer(photo)}
                      className={`relative overflow-hidden rounded-md border transition-all ${
                        isActive ? "border-accent ring-1 ring-accent" : "border-line/60 hover:border-accent/50"
                      } disabled:opacity-40`}
                      style={{ aspectRatio: "1" }}
                      title={isPrimary ? "Primary background (remove via layer list)" : undefined}
                    >
                      {thumbUrls.get(photo.id) ? (
                        <img src={thumbUrls.get(photo.id)} alt="" className="h-full w-full object-cover" draggable={false} />
                      ) : (
                        <div className="h-full w-full bg-surface-2" />
                      )}
                      {isActive && (
                        <span className="absolute inset-0 flex items-center justify-center bg-accent/20 text-[16px]">✓</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {hasAnyBg && (
        <button
          type="button"
          onClick={() => {
            if (!activeSpreadId) return;
            void updateSpread(activeSpreadId, (s) => ({ ...s, bg: undefined, bgLayers: [] }));
          }}
          className="w-full rounded-lg border border-line px-3 py-1.5 text-[11px] text-ink-faint transition-colors hover:bg-surface-2 hover:text-ink"
        >
          Reset to theme default
        </button>
      )}
    </div>
  );
}

// ─── Rotate tab ───────────────────────────────────────────────────────────────

function RotateTab({
  activeSpreadId,
  activeSpread,
  selectedFrameId,
}: {
  activeSpreadId: string | null;
  activeSpread: Spread | null;
  selectedFrameId: string | null;
}) {
  const selectedFrame = activeSpread?.frames.find((f) => f.id === selectedFrameId);
  const rotation = selectedFrame?.rotation ?? 0;

  if (!activeSpreadId) {
    return <p className="p-4 text-center text-[11px] text-ink-faint">Select a page first.</p>;
  }

  if (!selectedFrame) {
    return (
      <div className="flex flex-col items-center gap-3 p-6 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-surface-2">
          <IconRotate />
        </div>
        <p className="text-[12px] font-medium text-ink">Rotate Frame</p>
        <p className="text-[11px] text-ink-faint">Click a photo frame in the canvas to select it, then rotate it here.</p>
      </div>
    );
  }

  const setRotation = (deg: number) => {
    const fid = selectedFrameId;
    void updateSpread(activeSpreadId!, (s) => ({
      ...s,
      frames: s.frames.map((f) => f.id === fid ? { ...f, rotation: deg } : f),
    }));
  };

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="mb-1 text-[11px] font-medium text-ink">Rotate</p>
          <p className="text-[10px] text-ink-faint">Drag the slider or use buttons to rotate the selected frame.</p>
        </div>
        {rotation !== 0 && (
          <button type="button" onClick={() => setRotation(0)} className="text-[10px] text-ink-faint hover:text-ink">
            ↺ Reset
          </button>
        )}
      </div>

      {/* Rotation display */}
      <div className="flex items-center justify-center gap-2">
        <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-accent/40 bg-surface-2">
          <div
            className="h-8 w-8 rounded border-2 border-accent bg-surface-3"
            style={{ transform: `rotate(${rotation}deg)`, transition: "transform 0.1s" }}
          />
        </div>
        <span className="text-[20px] font-bold text-ink tabular-nums">{Math.round(rotation)}°</span>
      </div>

      <input
        type="range"
        min={-180}
        max={180}
        step={1}
        value={rotation}
        onChange={(e) => setRotation(Number(e.target.value))}
        className="w-full accent-[#a78bfa]"
      />

      {/* Quick rotate buttons */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setRotation(((rotation - 90) % 360 + 360) % 360 > 180 ? ((rotation - 90) % 360 + 360) % 360 - 360 : ((rotation - 90) % 360 + 360) % 360)}
          className="rounded-lg border border-line py-2 text-[12px] text-ink-dim transition-colors hover:bg-surface-2"
        >
          ↺ 90° CCW
        </button>
        <button
          type="button"
          onClick={() => setRotation(0)}
          className="rounded-lg border border-line py-2 text-[12px] text-ink-dim transition-colors hover:bg-surface-2"
        >
          Reset
        </button>
        <button
          type="button"
          onClick={() => setRotation(((rotation + 90) % 360 + 360) % 360 > 180 ? ((rotation + 90) % 360 + 360) % 360 - 360 : ((rotation + 90) % 360 + 360) % 360)}
          className="rounded-lg border border-line py-2 text-[12px] text-ink-dim transition-colors hover:bg-surface-2"
        >
          ↻ 90° CW
        </button>
      </div>

      {/* Flip options */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setRotation(-rotation)}
          className="rounded-lg border border-line py-2 text-[12px] text-ink-dim transition-colors hover:bg-surface-2"
        >
          Flip vertical
        </button>
        <button
          type="button"
          onClick={() => setRotation(180 - rotation)}
          className="rounded-lg border border-line py-2 text-[12px] text-ink-dim transition-colors hover:bg-surface-2"
        >
          Flip horizontal
        </button>
      </div>
    </div>
  );
}

// ─── Template tab ─────────────────────────────────────────────────────────────

const DESIGN_CATEGORY_LABELS: Record<BookDesignPreset["category"], string> = {
  editorial: "Editorial", classic: "Classic", modern: "Modern",
  documentary: "Documentary", portrait: "Portrait",
  wedding: "Wedding", travel: "Travel", family: "Family",
  portfolio: "Portfolio", seasonal: "Seasonal", pet: "Pet",
};

function TemplateTab({ projectId, size }: { projectId: string; size: BookSize }) {
  const [applying, setApplying] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const bookTemplates = useLiveQuery(() => db.bookTemplates.toArray());

  const applyDesign = async (design: BookDesignPreset) => {
    if (applying) return;
    setApplying(design.id);
    setDone(null);
    try {
      await applyBookDesign(projectId, design.id, size);
      setDone(design.id);
    } finally {
      setApplying(null);
    }
  };

  const applyTemplate = async (template: BookTemplate) => {
    if (applying) return;
    setApplying(template.id);
    setDone(null);
    try {
      await applyBookTemplateToProject(template.id, projectId);
      setDone(template.id);
    } finally {
      setApplying(null);
    }
  };

  return (
    <div className="flex flex-col">
      {/* ── Built-in Book Designs ── */}
      <div className="border-b border-line py-2">
        <div className="px-3 pb-2 pt-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-faint">Book Designs</p>
          <p className="mt-0.5 text-[9px] text-ink-faint">Apply a layout sequence to your entire photobook</p>
        </div>
        {BOOK_DESIGNS.map((design) => (
          <button
            key={design.id}
            type="button"
            disabled={!!applying}
            onClick={() => void applyDesign(design)}
            className="flex w-full items-start gap-2 border-t border-line/40 px-3 py-2.5 text-left transition-colors hover:bg-surface-2 disabled:opacity-50"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-ink">{design.name}</span>
                <span className="rounded-full bg-surface-3 px-1.5 py-px text-[8px] text-ink-faint">
                  {DESIGN_CATEGORY_LABELS[design.category]}
                </span>
              </div>
              <span className="text-[9px] leading-tight text-ink-faint">{design.description}</span>
            </div>
            <span className="ml-auto shrink-0 text-[10px]">
              {applying === design.id ? <span className="text-accent">…</span> : done === design.id ? <span className="text-green-400">✓</span> : null}
            </span>
          </button>
        ))}
        <p className="px-3 pt-1.5 pb-1 text-[9px] text-ink-faint">⚠ Replaces all page layouts — photos are kept</p>
      </div>

      {/* ── My Book Templates (from Book Templates library) ── */}
      <div className="flex flex-col gap-2 p-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-faint">My Templates</p>
        {bookTemplates === undefined ? (
          <p className="text-[11px] text-ink-faint">Loading…</p>
        ) : bookTemplates.length === 0 ? (
          <p className="text-[11px] text-ink-faint">
            No book templates yet — create one in the Book Templates library.
          </p>
        ) : (
          bookTemplates.map((t) => {
            const firstSpread = t.spreads[0];
            const totalSlots = t.spreads.reduce((s, sp) => s + sp.frames.length, 0);
            return (
              <button
                key={t.id}
                type="button"
                disabled={!!applying}
                onClick={() => void applyTemplate(t)}
                className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-surface-0 p-2 text-left transition-all hover:border-accent/40 hover:bg-surface-2 disabled:opacity-50"
              >
                <div className="h-10 w-16 shrink-0 overflow-hidden rounded border border-line bg-white">
                  {firstSpread ? (
                    <svg viewBox="0 0 200 100" width="100%" height="100%">
                      <rect width={200} height={100} fill="#fff" />
                      <line x1={100} y1={0} x2={100} y2={100} stroke="rgba(0,0,0,0.06)" strokeWidth={0.5} />
                      {firstSpread.frames.map((f, i) => (
                        <rect key={i} x={f.x * 200} y={f.y * 100} width={f.width * 200} height={f.height * 100} fill="#e4e4e4" rx={1} />
                      ))}
                    </svg>
                  ) : (
                    <div className="h-full w-full bg-surface-2" />
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[11px] font-medium text-ink">{t.name}</span>
                  <span className="text-[9px] text-ink-faint">
                    {t.spreads.length} spreads · {totalSlots} photos · {t.category}
                  </span>
                </div>
                <span className="ml-auto shrink-0 text-[10px]">
                  {applying === t.id ? <span className="text-accent">…</span> : done === t.id ? <span className="text-green-400">✓</span> : null}
                </span>
              </button>
            );
          })
        )}
        <p className="text-[9px] text-ink-faint">⚠ Applies template — replaces layouts, theme, and pages. Photos are kept.</p>
      </div>
    </div>
  );
}

// ─── Filter tab ───────────────────────────────────────────────────────────────

function FilterTab({ activeSpreadId, activeSpread }: { activeSpreadId: string | null; activeSpread: Spread | null }) {
  const current = activeSpread?.filter ?? "none";

  return (
    <div className="flex flex-col gap-2 p-3">
      {!activeSpreadId && (
        <p className="text-center text-[11px] text-ink-faint py-4">Select a page to apply a filter.</p>
      )}
      <div className="flex items-center justify-between">
        <p className="text-[10px] text-ink-faint">Color grading applied to all photos on this page.</p>
        {current !== "none" && activeSpreadId && (
          <button
            type="button"
            onClick={() => void updateSpread(activeSpreadId, (s) => ({ ...s, filter: "none" }))}
            className="shrink-0 text-[10px] text-ink-faint hover:text-ink"
          >↺ Reset</button>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        {FILTER_ORDER.map((f: PhotoFilter) => (
          <button
            key={f}
            type="button"
            disabled={!activeSpreadId}
            onClick={() =>
              activeSpreadId && void updateSpread(activeSpreadId, (s) => ({ ...s, filter: f }))
            }
            className={`flex items-center rounded-lg border px-3 py-2 text-left transition-colors ${
              current === f && activeSpreadId
                ? "border-accent bg-surface-2 text-ink"
                : "border-line bg-surface-0 text-ink-dim hover:bg-surface-1"
            } disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            <span className="flex-1 text-[12px]">{FILTER_LABELS[f]}</span>
            {current === f && activeSpreadId && (
              <span className="text-[10px] text-accent">✓</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Main panel ───────────────────────────────────────────────────────────────

type Tab = "ai" | "layout" | "border" | "text" | "bg" | "rotate" | "template" | "filter";

const TAB_CONFIG: { id: Tab; Icon: () => React.JSX.Element; label: string; short: string }[] = [
  { id: "ai",       Icon: IconAI,      label: "AI Design",  short: "AI"       },
  { id: "layout",   Icon: IconLayout,  label: "Layouts",    short: "Layout"   },
  { id: "border",   Icon: IconBorder,  label: "Border",     short: "Border"   },
  { id: "text",     Icon: IconText,    label: "Text",       short: "Text"     },
  { id: "bg",       Icon: IconBg,      label: "Background", short: "BG"       },
  { id: "rotate",   Icon: IconRotate,  label: "Rotate",     short: "Rotate"   },
  { id: "template", Icon: IconTheme,   label: "Template",   short: "Template" },
  { id: "filter",   Icon: IconFilter,  label: "Filter",     short: "Filter"   },
];

interface LeftPanelProps {
  projectId: string;
  themeId: ThemeId;
  photos: Photo[];
  activeSpreadId: string | null;
  activeSpread: Spread | null;
  size: BookSize;
  selectedFrameId: string | null;
  selectedTextId: string | null;
  /** Height in px of the bottom photo library panel, so the floating drawer
      stops above it instead of covering it. */
  bottomInsetPx?: number;
}

export function LeftPanel({
  projectId, themeId, photos,
  activeSpreadId, activeSpread, size, selectedFrameId, selectedTextId, bottomInsetPx = 0,
}: LeftPanelProps) {
  const [tab, setTab] = useState<Tab | null>(null);

  // Toggling the same icon still closes the drawer; clicking elsewhere in the
  // app (canvas, other panels) no longer does — the drawer stays open until
  // the icon is clicked again or the drawer's own close button is used.
  const toggleTab = (id: Tab) => setTab((prev) => (prev === id ? null : id));

  const drawerTitle = TAB_CONFIG.find((c) => c.id === tab)?.label ?? "";

  return (
    <aside className="relative z-20 flex h-full w-[68px] shrink-0 border-r border-line bg-surface-0">
      {/* Vertical icon strip — fixed width, always visible regardless of drawer state.
          The aside itself never resizes, so the canvas (a flex sibling) keeps the exact
          same container size and never re-centers or rescales the page, whether the
          drawer is open or closed. The drawer below floats over the canvas instead. */}
      <div
        className="flex h-full w-[68px] shrink-0 flex-col items-center gap-1 overflow-y-auto py-3"
      >
        {TAB_CONFIG.map(({ id, Icon, label, short }) => (
          <button
            key={id}
            type="button"
            title={label}
            onClick={() => toggleTab(id)}
            className="group flex w-full flex-col items-center gap-1.5 px-1.5 py-1.5"
          >
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 ease-[var(--ease-bounce)] group-hover:scale-110 group-active:scale-90 ${
              tab === id
                ? "bg-accent text-white shadow-[0_4px_10px_rgba(109,74,235,0.35)] scale-105"
                : "text-ink-dim group-hover:bg-surface-2"
            } ${id === "ai" ? "icon-twinkle" : ""}`}>
              <Icon />
            </span>
            <span className={`text-[9.5px] leading-none font-medium ${tab === id ? "text-accent" : "text-ink-faint"}`}>
              {short}
            </span>
          </button>
        ))}
      </div>

      {/* Side drawer — floats over the canvas as an overlay (not in normal flow),
          so the canvas container's size/position never changes and the page
          never moves or rescales, whether the drawer is open or closed. Stays
          open until the icon is clicked again or the close button is used.
          Pinned with `fixed` + explicit viewport offsets (top-[52px] matches
          TopBar's own h-[52px], left-[68px] matches the icon strip's own
          width) rather than `absolute` relative to the aside — that made its
          position depend on the aside's own positioning context, which is
          fragile across view changes (Edit/Overview/Preview all mount this
          same LeftPanel). Fixed positioning anchors it to the viewport
          directly, so it can never end up misplaced or behind the top bar.
          `bottom` tracks the resizable photo library panel's live height so
          the drawer stops above it instead of covering it. */}
      {tab && (
        <div
          key={tab}
          className="fixed left-[68px] top-[52px] z-30 flex w-60 flex-col border-r border-line bg-surface-0 shadow-[2px_0_12px_rgba(0,0,0,0.10)]"
          style={{ bottom: bottomInsetPx }}
        >
          {/* Drawer header */}
          <div className="flex shrink-0 items-center justify-between border-b border-line px-3 py-2">
            <span className="text-[11px] font-semibold text-ink">{drawerTitle}</span>
            <button
              type="button"
              onClick={() => setTab(null)}
              title="Close panel"
              className="grid h-6 w-6 place-items-center rounded-md text-[14px] text-ink-faint transition-all duration-150 ease-[var(--ease-bounce)] hover:scale-110 hover:bg-surface-2 hover:text-ink active:scale-90"
            >
              ✕
            </button>
          </div>

          {/* Drawer content with scrollbar */}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === "ai" && <AITab projectId={projectId} size={size} themeId={themeId} />}
            {tab === "layout" && <LayoutsTab activeSpreadId={activeSpreadId} size={size} />}
            {tab === "border" && <BorderTab activeSpreadId={activeSpreadId} activeSpread={activeSpread} />}
            {tab === "text" && <TextTab projectId={projectId} activeSpreadId={activeSpreadId} activeSpread={activeSpread} size={size} selectedTextId={selectedTextId} />}
            {tab === "bg" && <BGTab activeSpreadId={activeSpreadId} activeSpread={activeSpread} photos={photos} size={size} />}
            {tab === "rotate" && (
              <RotateTab activeSpreadId={activeSpreadId} activeSpread={activeSpread} selectedFrameId={selectedFrameId} />
            )}
            {tab === "template" && <TemplateTab projectId={projectId} size={size} />}
            {tab === "filter" && <FilterTab activeSpreadId={activeSpreadId} activeSpread={activeSpread} />}
          </div>
        </div>
      )}
    </aside>
  );
}
