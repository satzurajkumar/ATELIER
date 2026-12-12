"use client";

import React, { useState } from "react";
import { Plus } from "lucide-react";
import {
  PROFILE_COLOR_OPTIONS,
  PROFILE_FOCUS_CATEGORY_OPTIONS,
  PROFILE_MATERIAL_OPTIONS,
  PROFILE_STYLE_OPTIONS,
  PROFILE_VIBE_OPTIONS,
  type UserInterestPreferences,
} from "@/lib/types";

interface ChipGroupProps {
  label: string;
  options: readonly string[];
  selected: string[];
  onToggle: (value: string) => void;
  onAddCustom?: (value: string) => void;
  placeholder?: string;
}

function ChipGroup({
  label,
  options,
  selected,
  onToggle,
  onAddCustom,
  placeholder,
}: ChipGroupProps) {
  const [customVal, setCustomVal] = useState("");
  const selectedLower = new Set(selected.map((s) => s.toLowerCase()));
  const allChips = Array.from(
    new Set([
      ...options,
      ...selected.filter(
        (s) => !options.some((o) => o.toLowerCase() === s.toLowerCase())
      ),
    ])
  );

  const handleAdd = () => {
    const clean = customVal.trim();
    if (!clean || !onAddCustom) return;
    onAddCustom(clean);
    setCustomVal("");
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-stone-700">{label}</span>
        {onAddCustom && (
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={customVal}
              onChange={(e) => setCustomVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAdd();
                }
              }}
              placeholder={placeholder ?? "Add custom..."}
              className="w-28 rounded border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] text-stone-900 focus:border-stone-400 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAdd}
              className="rounded border border-stone-200 bg-white p-1 text-stone-600 hover:bg-stone-100"
              title={`Add custom ${label.toLowerCase()}`}
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {allChips.map((chip) => {
          const active = selectedLower.has(chip.toLowerCase());
          return (
            <button
              key={chip}
              type="button"
              onClick={() => onToggle(chip)}
              aria-pressed={active}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                active
                  ? "border-stone-900 bg-stone-900 text-white"
                  : "border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300 hover:bg-stone-100"
              }`}
            >
              {chip}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function InterestTagPicker({
  preferences,
  onChange,
}: {
  preferences: UserInterestPreferences;
  onChange: (next: UserInterestPreferences) => void;
}) {
  const toggleField = (
    field: keyof UserInterestPreferences,
    value: string
  ) => {
    const existing = preferences[field] ?? [];
    const exists = existing.some(
      (item) => item.toLowerCase() === value.toLowerCase()
    );
    const updated = exists
      ? existing.filter((item) => item.toLowerCase() !== value.toLowerCase())
      : [...existing, value];
    onChange({ ...preferences, [field]: updated });
  };

  const addCustomField = (
    field: keyof UserInterestPreferences,
    value: string
  ) => {
    const existing = preferences[field] ?? [];
    if (existing.some((item) => item.toLowerCase() === value.toLowerCase())) {
      return;
    }
    onChange({ ...preferences, [field]: [...existing, value] });
  };

  return (
    <div className="space-y-3.5">
      <ChipGroup
        label="Preferred Styles"
        options={PROFILE_STYLE_OPTIONS}
        selected={preferences.preferred_styles}
        onToggle={(val) => toggleField("preferred_styles", val)}
        onAddCustom={(val) => addCustomField("preferred_styles", val)}
        placeholder="e.g., Rockabilly"
      />

      <ChipGroup
        label="Preferred Vibes & Aesthetics"
        options={PROFILE_VIBE_OPTIONS}
        selected={preferences.preferred_vibes}
        onToggle={(val) => toggleField("preferred_vibes", val)}
        onAddCustom={(val) => addCustomField("preferred_vibes", val)}
        placeholder="e.g., Baroque"
      />

      <ChipGroup
        label="Favorite Colors"
        options={PROFILE_COLOR_OPTIONS}
        selected={preferences.preferred_colors}
        onToggle={(val) => toggleField("preferred_colors", val)}
        onAddCustom={(val) => addCustomField("preferred_colors", val)}
        placeholder="e.g., Emerald"
      />

      <ChipGroup
        label="Favorite Materials"
        options={PROFILE_MATERIAL_OPTIONS}
        selected={preferences.preferred_materials}
        onToggle={(val) => toggleField("preferred_materials", val)}
        onAddCustom={(val) => addCustomField("preferred_materials", val)}
        placeholder="e.g., Cashmere"
      />

      <ChipGroup
        label="Priority Asset Categories"
        options={PROFILE_FOCUS_CATEGORY_OPTIONS}
        selected={preferences.preferred_categories}
        onToggle={(val) =>
          toggleField("preferred_categories", val.toLowerCase())
        }
      />
    </div>
  );
}
