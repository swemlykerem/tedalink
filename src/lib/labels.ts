// Turkish labels shared by pages (client-safe).
import type { MaterialCategory } from "@/domain/types";

export const categoryLabels: Record<MaterialCategory, string> = {
  packaging: "Ambalaj",
  fasteners: "Bağlantı elemanları",
  consumables: "Sarf malzemeleri",
  "spare-parts": "Yedek parça",
  coating: "Kaplama (fason)",
  "heat-treatment": "Isıl işlem (fason)",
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
