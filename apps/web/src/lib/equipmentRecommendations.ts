import {
  type EqModelResponseDto,
  EquipmentCategory,
} from "@/app/models/equipment/equipment";

const complementaryCategories: Record<EquipmentCategory, EquipmentCategory[]> =
  {
    [EquipmentCategory.Camera]: [
      EquipmentCategory.Lens,
      EquipmentCategory.Card,
      EquipmentCategory.Battery,
      EquipmentCategory.Stand,
      EquipmentCategory.Sound,
      EquipmentCategory.Light,
    ],
    [EquipmentCategory.Lens]: [
      EquipmentCategory.Camera,
      EquipmentCategory.Stand,
      EquipmentCategory.Light,
    ],
    [EquipmentCategory.Card]: [EquipmentCategory.Camera],
    [EquipmentCategory.Battery]: [
      EquipmentCategory.Camera,
      EquipmentCategory.Light,
      EquipmentCategory.Sound,
    ],
    [EquipmentCategory.Charger]: [
      EquipmentCategory.Battery,
      EquipmentCategory.Camera,
    ],
    [EquipmentCategory.Sound]: [
      EquipmentCategory.Camera,
      EquipmentCategory.Stand,
      EquipmentCategory.Battery,
    ],
    [EquipmentCategory.Stand]: [
      EquipmentCategory.Camera,
      EquipmentCategory.Light,
      EquipmentCategory.Sound,
    ],
    [EquipmentCategory.Light]: [
      EquipmentCategory.Stand,
      EquipmentCategory.Battery,
      EquipmentCategory.Camera,
    ],
    [EquipmentCategory.Other]: [
      EquipmentCategory.Camera,
      EquipmentCategory.Stand,
    ],
    [EquipmentCategory.Filters]: [EquipmentCategory.Lens],
  };

function normalize(value: unknown) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function getCompatibilityTokens(model: EqModelResponseDto) {
  return [
    normalize(model.name),
    ...Object.values(model.attributes).map(normalize),
  ]
    .join(" ")
    .split(/[\s,/;-]+/)
    .filter((token) => token.length > 2);
}

const nameCollator = new Intl.Collator("ru", { sensitivity: "base" });

function scoreRecommendation(
  sourceId: number,
  categoryRanks: Map<EquipmentCategory, number>,
  sourceTokens: Set<string>,
  candidate: EqModelResponseDto,
) {
  if (sourceId === candidate.id) {
    return 0;
  }

  const categoryIndex = categoryRanks.get(candidate.category);
  if (categoryIndex === undefined) {
    return 0;
  }

  const candidateTokens = getCompatibilityTokens(candidate);
  let tokenMatches = 0;
  for (const token of candidateTokens) {
    if (sourceTokens.has(token)) {
      tokenMatches++;
    }
  }

  return 100 - categoryIndex * 10 + tokenMatches * 6;
}

export function getEquipmentRecommendations(
  source: EqModelResponseDto,
  models: EqModelResponseDto[],
  limit = 3,
) {
  const categories = complementaryCategories[source.category];
  if (!categories?.length) {
    return [];
  }
  const categoryRanks = new Map<EquipmentCategory, number>(
    categories.map((category, index) => [category, index]),
  );
  const sourceTokens = new Set(getCompatibilityTokens(source));
  const scored: Array<{ model: EqModelResponseDto; score: number }> = [];
  for (const model of models) {
    const score = scoreRecommendation(
      source.id,
      categoryRanks,
      sourceTokens,
      model,
    );
    if (score > 0) {
      scored.push({ model, score });
    }
  }
  return scored
    .sort(
      (a, b) =>
        b.score - a.score || nameCollator.compare(a.model.name, b.model.name),
    )
    .slice(0, limit)
    .map((item) => item.model);
}
