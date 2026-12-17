"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Film, Loader2, Lock, RotateCcw, Square, Volume2 } from "lucide-react";
import {
  getAnthemMeta,
  getPlayingClubAnthem,
  playClubAnthem,
  stopClubAnthem,
} from "@/lib/audio/clubAnthem";
import {
  STICKER_CATEGORIES,
  STICKERS,
  stickerDataUri,
  type StickerCategory,
} from "@/lib/stickers/stickerCatalog";
import {
  autoContrastTextColor,
  DEFAULT_PATTERN_LOGO_SIZE,
  DEFAULT_PATTERN_LOGO_SPACING,
  frameCss,
  normalizeHexColor,
  PATTERN_CATEGORY_GROUPS,
  PATTERN_PRESETS,
  type ClubAnthemId,
  type PatternPreset,
} from "@/lib/canvas/framePresets";
import type { FrameStyle } from "@/types/photobooth";

export type AnimationExportMode = "strip-cycle" | "slide-focus";

export function StickerPickerPanel({
  onSelectSticker,
}: {
  onSelectSticker: (stickerId: string) => void;
}) {
  const [category, setCategory] = useState<"all" | StickerCategory>("all");

  const filtered =
    category === "all"
      ? STICKERS
      : STICKERS.filter((s) => s.category === category);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kategori stiker">
        {STICKER_CATEGORIES.map((c) => {
          const active = category === c.id;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              onClick={() => setCategory(c.id)}
              className={`min-h-11 rounded-xl border px-3 text-xs font-bold transition ${
                active
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-white text-slate-800 hover:border-slate-500 hover:bg-slate-50"
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      <div className="grid max-h-[340px] grid-cols-4 gap-2 overflow-y-auto pr-1">
        {filtered.map((s) => (
          <button
            key={s.id}
            type="button"
            title={s.name}
            aria-label={`Tambah stiker ${s.name}`}
            onClick={() => onSelectSticker(s.id)}
            className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-slate-300 bg-slate-50 p-1.5 transition hover:border-slate-600 hover:bg-slate-100"
          >
            <Image
              src={stickerDataUri(s.id)}
              alt={s.name}
              width={44}
              height={44}
              unoptimized
              className="h-11 w-11 object-contain"
              draggable={false}
            />
            <span className="max-w-full truncate text-[10px] font-bold text-slate-700">
              {s.name}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function CustomColorControls({
  currentValue,
  isSolid,
  onPickColor,
  idPrefix,
}: {
  currentValue: string;
  isSolid: boolean;
  onPickColor: (hex: string, textColor: string) => void;
  idPrefix: string;
}) {
  const validInitial = normalizeHexColor(isSolid ? currentValue : "") ?? "#0369a1";
  const [hexDraft, setHexDraft] = useState(validInitial.toUpperCase());
  const [editingHex, setEditingHex] = useState(false);

  const pickerValue = normalizeHexColor(isSolid ? currentValue : "") ?? validInitial;
  const displayedInput = editingHex ? hexDraft : pickerValue.toUpperCase();

  const handleHexChange = (val: string) => {
    setHexDraft(val);
    const normalized = normalizeHexColor(val);
    if (normalized) {
      onPickColor(normalized, autoContrastTextColor(normalized));
    }
  };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 p-2.5">
      <label
        htmlFor={`${idPrefix}-color-wheel`}
        className="text-xs font-bold text-slate-800"
      >
        Warna kustom
      </label>
      <input
        id={`${idPrefix}-color-wheel`}
        type="color"
        value={pickerValue}
        onChange={(e) => {
          const hex = e.target.value;
          setHexDraft(hex.toUpperCase());
          onPickColor(hex, autoContrastTextColor(hex));
        }}
        aria-label="Pilih warna frame kustom dari spektrum"
        className="h-11 w-14 shrink-0 rounded-lg border border-slate-500 bg-white p-1"
      />
      <div className="min-w-[110px] flex-1">
        <label htmlFor={`${idPrefix}-color-hex`} className="sr-only">
          Kode warna hex
        </label>
        <input
          id={`${idPrefix}-color-hex`}
          type="text"
          value={displayedInput}
          maxLength={7}
          onFocus={() => {
            setEditingHex(true);
            setHexDraft(pickerValue.toUpperCase());
          }}
          onBlur={() => {
            setEditingHex(false);
            const normalized = normalizeHexColor(hexDraft);
            if (normalized) {
              setHexDraft(normalized.toUpperCase());
              onPickColor(normalized, autoContrastTextColor(normalized));
            } else {
              setHexDraft(pickerValue.toUpperCase());
            }
          }}
          onChange={(e) => handleHexChange(e.target.value)}
          placeholder="#0369A1"
          spellCheck={false}
          className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 font-mono text-xs font-bold uppercase text-slate-900 placeholder:text-slate-500"
        />
      </div>
    </div>
  );
}

export function PatternColorControls({
  patternId,
  isPattern,
  patternBg,
  patternFg,
  idPrefix,
  onChangeColors,
  onResetColors,
}: {
  patternId: string;
  isPattern: boolean;
  patternBg?: string;
  patternFg?: string;
  idPrefix: string;
  onChangeColors: (bg: string, fg: string, textColor: string) => void;
  onResetColors: (presetText: string) => void;
}) {
  const [bgDraft, setBgDraft] = useState("");
  const [editingBg, setEditingBg] = useState(false);
  const [fgDraft, setFgDraft] = useState("");
  const [editingFg, setEditingFg] = useState(false);

  const preset = isPattern ? PATTERN_PRESETS.find((p) => p.id === patternId) : undefined;
  if (!preset || preset.anthemId) return null;

  const activeBg = normalizeHexColor(patternBg ?? "") ?? preset.bg;
  const activeFg = normalizeHexColor(patternFg ?? "") ?? preset.fg;
  const hasCustom = activeBg !== preset.bg || activeFg !== preset.fg;

  const displayedBg = editingBg ? bgDraft : activeBg.toUpperCase();
  const displayedFg = editingFg ? fgDraft : activeFg.toUpperCase();

  return (
    <div className="mt-3 space-y-2.5 rounded-xl border border-slate-300 bg-slate-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-extrabold text-slate-900">
          Ubah warna pola {preset.name}
        </p>
        {hasCustom && (
          <button
            type="button"
            onClick={() => onResetColors(preset.text)}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-400 bg-white px-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset</span>
          </button>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <label
            htmlFor={`${idPrefix}-pattern-bg`}
            className="w-14 shrink-0 text-xs font-bold text-slate-800"
          >
            Latar
          </label>
          <input
            id={`${idPrefix}-pattern-bg`}
            type="color"
            value={activeBg}
            onChange={(e) => {
              const hex = e.target.value;
              setBgDraft(hex.toUpperCase());
              onChangeColors(hex, activeFg, autoContrastTextColor(hex));
            }}
            aria-label={`Warna latar pola ${preset.name}`}
            className="h-11 w-14 shrink-0 rounded-lg border border-slate-500 bg-white p-1"
          />
          <label htmlFor={`${idPrefix}-pattern-bg-hex`} className="sr-only">
            Kode hex warna latar pola
          </label>
          <input
            id={`${idPrefix}-pattern-bg-hex`}
            type="text"
            value={displayedBg}
            maxLength={7}
            spellCheck={false}
            onFocus={() => {
              setEditingBg(true);
              setBgDraft(activeBg.toUpperCase());
            }}
            onBlur={() => {
              setEditingBg(false);
              const norm = normalizeHexColor(bgDraft);
              if (norm) {
                setBgDraft(norm.toUpperCase());
                onChangeColors(norm, activeFg, autoContrastTextColor(norm));
              }
            }}
            onChange={(e) => {
              const v = e.target.value;
              setBgDraft(v);
              const norm = normalizeHexColor(v);
              if (norm) onChangeColors(norm, activeFg, autoContrastTextColor(norm));
            }}
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-500 bg-white px-3 font-mono text-xs font-bold uppercase text-slate-900"
          />
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor={`${idPrefix}-pattern-fg`}
            className="w-14 shrink-0 text-xs font-bold text-slate-800"
          >
            Motif
          </label>
          <input
            id={`${idPrefix}-pattern-fg`}
            type="color"
            value={activeFg}
            onChange={(e) => {
              const hex = e.target.value;
              setFgDraft(hex.toUpperCase());
              onChangeColors(activeBg, hex, autoContrastTextColor(activeBg));
            }}
            aria-label={`Warna motif pola ${preset.name}`}
            className="h-11 w-14 shrink-0 rounded-lg border border-slate-500 bg-white p-1"
          />
          <label htmlFor={`${idPrefix}-pattern-fg-hex`} className="sr-only">
            Kode hex warna motif pola
          </label>
          <input
            id={`${idPrefix}-pattern-fg-hex`}
            type="text"
            value={displayedFg}
            maxLength={7}
            spellCheck={false}
            onFocus={() => {
              setEditingFg(true);
              setFgDraft(activeFg.toUpperCase());
            }}
            onBlur={() => {
              setEditingFg(false);
              const norm = normalizeHexColor(fgDraft);
              if (norm) {
                setFgDraft(norm.toUpperCase());
                onChangeColors(activeBg, norm, autoContrastTextColor(activeBg));
              }
            }}
            onChange={(e) => {
              const v = e.target.value;
              setFgDraft(v);
              const norm = normalizeHexColor(v);
              if (norm) onChangeColors(activeBg, norm, autoContrastTextColor(activeBg));
            }}
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-500 bg-white px-3 font-mono text-xs font-bold uppercase text-slate-900"
          />
        </div>
      </div>
    </div>
  );
}

export function SeparatedPatternControls({
  frameStyle,
  idPrefix,
  onSelectPattern,
  onChangePatternColors,
  onResetPatternColors,
  onChangeLogoTiling,
}: {
  frameStyle: FrameStyle;
  idPrefix: string;
  onSelectPattern: (preset: PatternPreset) => void;
  onChangePatternColors: (bg: string, fg: string, textColor: string) => void;
  onResetPatternColors: (presetText: string) => void;
  onChangeLogoTiling: (patch: { patternLogoSize?: number; patternLogoSpacing?: number }) => void;
}) {
  const isPattern = frameStyle.type === "pattern";
  const activePreset = isPattern
    ? PATTERN_PRESETS.find((p) => p.id === frameStyle.value)
    : undefined;
  const activeCategory = activePreset?.patternCategory;

  return (
    <>
      {PATTERN_CATEGORY_GROUPS.map((group) => (
        <div key={group.id}>
          <h3 className="mb-2 text-xs font-extrabold text-slate-800">{group.title}</h3>
          <div className="flex flex-wrap gap-2">
            {group.items.map((p) => {
              const active = isPattern && frameStyle.value === p.id;
              const customBg = active && !p.anthemId ? frameStyle.patternBg : undefined;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPattern(p)}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-bold transition ${
                    active
                      ? "border-sky-700 ring-2 ring-sky-700/30"
                      : "border-slate-300 hover:border-slate-600"
                  }`}
                  style={{
                    background: customBg ?? frameCss("pattern", p.id),
                    color: customBg ? frameStyle.textColor : p.text,
                  }}
                >
                  {p.logoUrl && (
                    <Image
                      src={p.logoUrl}
                      alt=""
                      width={18}
                      height={18}
                      unoptimized
                      className="h-[18px] w-[18px] shrink-0 object-contain"
                    />
                  )}
                  <span>{p.name}</span>
                </button>
              );
            })}
          </div>

          {group.id === "paper" && activeCategory === "paper" && (
            <PatternColorControls
              idPrefix={idPrefix}
              isPattern={isPattern}
              patternId={frameStyle.value}
              patternBg={frameStyle.patternBg}
              patternFg={frameStyle.patternFg}
              onChangeColors={onChangePatternColors}
              onResetColors={onResetPatternColors}
            />
          )}

          {group.id !== "paper" && activeCategory === group.id && (
            <ClubAnthemControls
              idPrefix={idPrefix}
              isPattern={isPattern}
              patternId={frameStyle.value}
              logoSize={frameStyle.patternLogoSize}
              logoSpacing={frameStyle.patternLogoSpacing}
              onChangeLogoTiling={onChangeLogoTiling}
            />
          )}
        </div>
      ))}
    </>
  );
}

export function ClubAnthemControls({
  patternId,
  isPattern,
  logoSize,
  logoSpacing,
  onChangeLogoTiling,
  idPrefix = "club",
}: {
  patternId: string;
  isPattern: boolean;
  logoSize?: number;
  logoSpacing?: number;
  onChangeLogoTiling?: (patch: { patternLogoSize?: number; patternLogoSpacing?: number }) => void;
  idPrefix?: string;
}) {
  const [playingId, setPlayingId] = useState<ClubAnthemId | null>(() => getPlayingClubAnthem());

  useEffect(() => {
    return () => {
      stopClubAnthem();
    };
  }, []);

  const preset = isPattern ? PATTERN_PRESETS.find((p) => p.id === patternId) : undefined;
  const anthemId = preset?.anthemId;

  if (!anthemId || !preset) return null;

  const isPlayingThis = playingId === anthemId;
  const meta = getAnthemMeta(anthemId);
  const curSize = logoSize ?? DEFAULT_PATTERN_LOGO_SIZE;
  const curSpacing = logoSpacing ?? DEFAULT_PATTERN_LOGO_SPACING;
  const hasCustomTiling =
    curSize !== DEFAULT_PATTERN_LOGO_SIZE || curSpacing !== DEFAULT_PATTERN_LOGO_SPACING;

  const handleToggle = () => {
    if (isPlayingThis) {
      stopClubAnthem();
      setPlayingId(null);
      return;
    }
    const started = playClubAnthem(anthemId);
    setPlayingId(started ? anthemId : null);
  };

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-slate-300 bg-slate-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-slate-900">
            Tema {preset.clubTitle ?? preset.name}
          </p>
          <p className="truncate text-[11px] font-semibold text-slate-700">
            {isPlayingThis ? `Sedang diputar: ${meta.title}` : meta.title}
          </p>
        </div>
        <button
          type="button"
          aria-pressed={isPlayingThis}
          onClick={handleToggle}
          className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition ${
            isPlayingThis
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-600 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
          }`}
        >
          {isPlayingThis ? (
            <>
              <Square size={13} aria-hidden="true" />
              <span>Hentikan Lagu</span>
            </>
          ) : (
            <>
              <Volume2 size={14} aria-hidden="true" />
              <span>Putar Anthem</span>
            </>
          )}
        </button>
      </div>

      {onChangeLogoTiling && (
        <div className="space-y-2 border-t border-slate-200 pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-800">Atur pola logo</span>
            {hasCustomTiling && (
              <button
                type="button"
                onClick={() =>
                  onChangeLogoTiling({
                    patternLogoSize: undefined,
                    patternLogoSpacing: undefined,
                  })
                }
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-400 bg-white px-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>Reset pola</span>
              </button>
            )}
          </div>
          <div>
            <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
              <label htmlFor={`${idPrefix}-logo-size`}>Ukuran logo</label>
              <span className="tabular-nums">{curSize} px</span>
            </div>
            <input
              id={`${idPrefix}-logo-size`}
              type="range"
              min={24}
              max={96}
              value={curSize}
              onChange={(e) =>
                onChangeLogoTiling({ patternLogoSize: Number(e.target.value) })
              }
              className="range-studio w-full"
            />
          </div>
          <div>
            <div className="mb-1 flex justify-between text-xs font-bold text-slate-700">
              <label htmlFor={`${idPrefix}-logo-spacing`}>Jarak antar logo</label>
              <span className="tabular-nums">{curSpacing} px</span>
            </div>
            <input
              id={`${idPrefix}-logo-spacing`}
              type="range"
              min={76}
              max={220}
              value={curSpacing}
              onChange={(e) =>
                onChangeLogoTiling({ patternLogoSpacing: Number(e.target.value) })
              }
              className="range-studio w-full"
            />
          </div>
        </div>
      )}

      {preset.logoCredit && (
        <p className="w-full text-[11px] font-medium text-slate-600">
          Ikon{" "}
          <a
            href={preset.logoCredit.url}
            target="_blank"
            rel="noreferrer"
            className="underline hover:text-slate-900"
          >
            {preset.logoCredit.label}
          </a>
        </p>
      )}
    </div>
  );
}

export function AnimatedMomentExportBox({
  canExport,
  mode,
  onModeChange,
  exporting,
  onExport,
  upgradeHref = "/pricing",
}: {
  canExport: boolean;
  mode: AnimationExportMode;
  onModeChange: (m: AnimationExportMode) => void;
  exporting: "gif" | "webm" | null;
  onExport: (format: "gif" | "webm") => void;
  upgradeHref?: string;
}) {
  if (!canExport) {
    return (
      <Link
        href={upgradeHref}
        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100"
      >
        <Lock size={13} aria-hidden="true" />
        <span>Ekspor GIF / WebM Strip Siklus &amp; Live Moment (Khusus Pro)</span>
      </Link>
    );
  }

  return (
    <div className="space-y-2 rounded-xl border border-slate-300 bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-slate-900">Ekspor Animasi</span>
        <span className="text-[11px] font-semibold text-slate-600">
          {mode === "strip-cycle"
            ? "Kartu strip utuh, foto berganti siklik"
            : "Satu foto penuh bergantian"}
        </span>
      </div>

      <div
        role="group"
        aria-label="Pilih bentuk animasi ekspor"
        className="grid grid-cols-2 gap-1.5"
      >
        <button
          type="button"
          aria-pressed={mode === "strip-cycle"}
          onClick={() => onModeChange("strip-cycle")}
          className={`min-h-11 rounded-xl border px-2.5 text-xs font-bold transition ${
            mode === "strip-cycle"
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
          }`}
        >
          Strip Card (Siklus)
        </button>
        <button
          type="button"
          aria-pressed={mode === "slide-focus"}
          onClick={() => onModeChange("slide-focus")}
          className={`min-h-11 rounded-xl border px-2.5 text-xs font-bold transition ${
            mode === "slide-focus"
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-500 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
          }`}
        >
          Slide Fokus
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={exporting !== null}
          onClick={() => onExport("gif")}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-white px-3 text-xs font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200 disabled:opacity-50"
        >
          {exporting === "gif" ? (
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          ) : (
            <Film size={14} aria-hidden="true" />
          )}
          <span>Unduh GIF</span>
        </button>
        <button
          type="button"
          disabled={exporting !== null}
          onClick={() => onExport("webm")}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-white px-3 text-xs font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200 disabled:opacity-50"
        >
          {exporting === "webm" ? (
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          ) : (
            <Film size={14} aria-hidden="true" />
          )}
          <span>Unduh WebM</span>
        </button>
      </div>
    </div>
  );
}
