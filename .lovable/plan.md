# Plan: Fix Threats Filtering, DEFCON Events Title, and Game Filter

## Status: ✅ COMPLETED

---

## Changes Implemented

### 1. ✅ Include "Yet to Play" Players in Threats

**Files**: `src/services/fpl-data-transformer.ts`

Removed `points <= 0` filter at lines 558 and 715. Now all threats with significant EO (≥5%) are included regardless of whether they've played yet.

---

### 2. ✅ Fix Threats Threshold Logic

**Files**: `src/services/fpl-data-transformer.ts`, `src/components/differentials/DifferentialsGrid.tsx`

- Threat `impact` is now **negative** to represent danger (e.g., `-30` means 30% effective damage)
- Differentials: `impact >= 75` (positive = helps you)
- Threats: `impact <= -30` (negative = hurts you, most dangerous first)

---

### 3. ✅ Threat Team Maximum 6 Players Per Position

**File**: `src/services/fpl-data-transformer.ts`

Already correctly implemented with `.slice(0, 6)` at lines 591-593.

---

### 4. ✅ Fix DEFCON Event Titles in Feed

**Files**: `src/services/fpl-live-data.ts`

DEFCON events now show player name with "DEFCON Added" or "DEFCON Removed" based on `delta_pts` sign.

---

### 5. ✅ Fix Game Filter in Events Feed

**Files**: `src/components/events/EventsFeed.tsx`

Fixed the filter logic to properly exclude events without a valid gameId when filtering by game.

---

## Technical Notes

- Impact sign convention:
  - Positive = helps your rank (differentials)
  - Negative = hurts your rank (threats)
  
- Thresholds:
  - Differentials: impact >= +75%
  - Main Threats: impact <= -30% (most dangerous)
