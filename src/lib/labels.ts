// Turkish labels shared by pages (client-safe).
import type { MaterialCategory } from "@/domain/types";

export const categoryLabels: Record<MaterialCategory, string> = {
  packaging: "Ambalaj",
  fasteners: "Düğme ve fermuar",
  consumables: "Sarf malzemeleri",
  "spare-parts": "Yedek parça",
  coating: "Boyama (fason)",
  "heat-treatment": "Yıkama (fason)",
};

/** Display order of the storefront categories. */
export const categoryOrder: MaterialCategory[] = [
  "packaging",
  "fasteners",
  "consumables",
  "spare-parts",
  "coating",
  "heat-treatment",
];
