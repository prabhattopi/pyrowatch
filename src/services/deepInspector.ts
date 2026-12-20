import { computeBoxArea, getHazardMeta } from "../domain";
import type { HazardEvent } from "../types/hazard";

export interface DeepInspectResult {
  source: "gemini-flash" | "local-heuristic";
  verdict: "CONFIRMED_HAZARD" | "NEEDS_MANUAL_CHECK" | "LOW_RISK_MONITOR";
  summary: string;
  reasoning: string;
  checklist: string[];
}

function runLocalHeuristic(event: HazardEvent): DeepInspectResult {
  const meta = getHazardMeta(event.hazardClass);
  const areaPctRaw = Math.round(computeBoxArea(event.box) * 100);
  const areaLabel = areaPctRaw < 1 ? "<1%" : `~${areaPctRaw}%`;
  const isCritical = event.severity === "critical";
  const isProxy = event.mappingSource === "proxy";

  let verdict: DeepInspectResult["verdict"] = "LOW_RISK_MONITOR";
  if (isCritical && event.confidence >= 0.45) {
    verdict = "CONFIRMED_HAZARD";
  } else if (isCritical || event.severity === "high" || isProxy) {
    verdict = "NEEDS_MANUAL_CHECK";
  }

  const reasoningParts = [
    `Detected as "${event.rawLabel}" (${Math.round(event.confidence * 100)}% confidence, ${areaLabel} frame footprint).`,
    isProxy
      ? "Because this came from a general COCO-80 proxy model, confirm visually whether the object contains an embedded rechargeable battery before resuming compaction."
      : "Direct hazard-class match aligned with MRF safety taxonomy.",
    meta.rationale,
  ];

  const checklist =
    event.hazardClass === "li_ion_battery"
      ? [
          "Keep conveyor halted until object is removed with insulated tongs.",
          "Inspect casing for swelling, odor, heat, or punctured foil pouch.",
          "Place inside sand-lined, fire-rated lithium containment drum (not standard trash).",
          "Log shift event via SQL Analytics → Export CSV for compliance record.",
        ]
      : event.hazardClass === "pressurized_can"
        ? [
            "Isolate canister before the baler, shredder, or magnetic separator.",
            "Check valve cap integrity; store upright in hazardous aerosol cage.",
            "Never puncture or manually compress pressurized containers.",
          ]
        : event.hazardClass === "e_waste_device"
          ? [
              "Divert item to e-waste disassembly tote.",
              "Verify if internal rechargeable cell/power pack is present.",
              "Do not allow printed circuit boards into paper or plastic bales.",
            ]
          : event.hazardClass === "tangler_film"
            ? [
                "Pull plastic film/cord clear before rotating disk or star screens.",
                "Route soft film to dedicated film-drop collection bin.",
                "Monitor upstream bin audits for recurring wishcycled bags.",
              ]
            : [
                "Separate heavily soiled/wet material to prevent clean fiber bale rejection.",
                "Flag source load segment in SQL Analytics for contamination tracking.",
              ];

  return {
    source: "local-heuristic",
    verdict,
    summary:
      verdict === "CONFIRMED_HAZARD"
        ? `High-priority ${meta.displayName} — immediate diversion required.`
        : verdict === "NEEDS_MANUAL_CHECK"
          ? `Visual operator check recommended for ${meta.displayName}.`
          : `Routine contaminant warning — clear before downstream sorting.`,
    reasoning: reasoningParts.join(" "),
    checklist,
  };
}

/**
 * Optional hybrid multimodal verification using Google Gemini Flash free tier.
 * Gracefully falls back to local safety triage if no API key is configured.
 */
export async function inspectHazardEvent(
  event: HazardEvent,
  snapshotDataUrl: string | null,
  overrideApiKey?: string,
): Promise<DeepInspectResult> {
  const apiKey =
    overrideApiKey?.trim() || (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim();

  if (!apiKey) {
    return runLocalHeuristic(event);
  }

  const parts: Array<Record<string, unknown>> = [
    {
      text: `You are an MRF (Material Recovery Facility) safety engineer inspecting a flagged recycling-line hazard.
Flagged label: "${event.rawLabel}" mapped to "${event.hazardClass}" (confidence ${Math.round(event.confidence * 100)}%, mapping: ${event.mappingSource}).
Respond ONLY as strict JSON with keys:
- verdict: "CONFIRMED_HAZARD" | "NEEDS_MANUAL_CHECK" | "LOW_RISK_MONITOR"
- summary: concise 1-sentence conclusion
- reasoning: 2-sentence explanation of real fire/jam risk
- checklist: array of 3 short operator safety steps`,
    },
  ];

  if (snapshotDataUrl && snapshotDataUrl.startsWith("data:image/")) {
    const [header, base64Data] = snapshotDataUrl.split(",");
    const mimeMatch = header?.match(/data:(image\/[a-zA-Z+]+);base64/);
    if (base64Data && mimeMatch?.[1]) {
      parts.push({
        inline_data: {
          mime_type: mimeMatch[1],
          data: base64Data,
        },
      });
    }
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
    }),
  });

  if (!response.ok) {
    const fallback = runLocalHeuristic(event);
    return {
      ...fallback,
      reasoning: `Gemini API returned HTTP ${response.status}; showing local safety triage instead. ${fallback.reasoning}`,
    };
  }

  const json = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    return runLocalHeuristic(event);
  }

  const parsed = JSON.parse(text) as Partial<DeepInspectResult>;
  const validVerdict: DeepInspectResult["verdict"] =
    parsed.verdict === "CONFIRMED_HAZARD" ||
    parsed.verdict === "NEEDS_MANUAL_CHECK" ||
    parsed.verdict === "LOW_RISK_MONITOR"
      ? parsed.verdict
      : "NEEDS_MANUAL_CHECK";

  return {
    source: "gemini-flash",
    verdict: validVerdict,
    summary: parsed.summary || "Multimodal verification complete.",
    reasoning: parsed.reasoning || "Analyzed captured frame against MRF hazard taxonomy.",
    checklist:
      Array.isArray(parsed.checklist) && parsed.checklist.length > 0
        ? parsed.checklist.slice(0, 4)
        : runLocalHeuristic(event).checklist,
  };
}
