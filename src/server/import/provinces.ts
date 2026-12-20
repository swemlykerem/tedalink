import type { Location } from "@/domain/types";
import { normalize } from "@/lib/import-types";

// Approximate city centres in licence plate order.
const centres: [string, number, number][] = [
  ["Adana", 37, 35.32], ["Adıyaman", 37.76, 38.28], ["Afyonkarahisar", 38.76, 30.54],
  ["Ağrı", 39.72, 43.05], ["Amasya", 40.65, 35.84], ["Ankara", 39.93, 32.86],
  ["Antalya", 36.89, 30.71], ["Artvin", 41.18, 41.82], ["Aydın", 37.85, 27.84],
  ["Balıkesir", 39.65, 27.89], ["Bilecik", 40.14, 29.98], ["Bingöl", 38.89, 40.5],
  ["Bitlis", 38.4, 42.11], ["Bolu", 40.74, 31.61], ["Burdur", 37.72, 30.29],
  ["Bursa", 40.19, 29.06], ["Çanakkale", 40.15, 26.41], ["Çankırı", 40.6, 33.62],
  ["Çorum", 40.55, 34.96], ["Denizli", 37.78, 29.09], ["Diyarbakır", 37.91, 40.24],
  ["Edirne", 41.68, 26.56], ["Elazığ", 38.68, 39.22], ["Erzincan", 39.75, 39.49],
  ["Erzurum", 39.91, 41.27], ["Eskişehir", 39.77, 30.52], ["Gaziantep", 37.07, 37.38],
  ["Giresun", 40.92, 38.39], ["Gümüşhane", 40.46, 39.48], ["Hakkâri", 37.57, 43.74],
  ["Hatay", 36.2, 36.16], ["Isparta", 37.76, 30.55], ["Mersin", 36.8, 34.63],
  ["İstanbul", 41.01, 28.98], ["İzmir", 38.42, 27.14], ["Kars", 40.6, 43.1],
  ["Kastamonu", 41.38, 33.78], ["Kayseri", 38.72, 35.48], ["Kırklareli", 41.74, 27.22],
  ["Kırşehir", 39.15, 34.16], ["Kocaeli", 40.77, 29.94], ["Konya", 37.87, 32.49],
  ["Kütahya", 39.42, 29.98], ["Malatya", 38.35, 38.31], ["Manisa", 38.62, 27.43],
  ["Kahramanmaraş", 37.58, 36.93], ["Mardin", 37.31, 40.74], ["Muğla", 37.22, 28.36],
  ["Muş", 38.73, 41.49], ["Nevşehir", 38.62, 34.72], ["Niğde", 37.97, 34.68],
  ["Ordu", 40.98, 37.88], ["Rize", 41.02, 40.52], ["Sakarya", 40.78, 30.4],
  ["Samsun", 41.29, 36.33], ["Siirt", 37.93, 41.94], ["Sinop", 42.03, 35.15],
  ["Sivas", 39.75, 37.02], ["Tekirdağ", 40.98, 27.51], ["Tokat", 40.32, 36.55],
  ["Trabzon", 41, 39.72], ["Tunceli", 39.11, 39.55], ["Şanlıurfa", 37.16, 38.79],
  ["Uşak", 38.68, 29.41], ["Van", 38.5, 43.38], ["Yozgat", 39.82, 34.81],
  ["Zonguldak", 41.46, 31.8], ["Aksaray", 38.37, 34.03], ["Bayburt", 40.26, 40.22],
  ["Karaman", 37.18, 33.22], ["Kırıkkale", 39.85, 33.51], ["Batman", 37.89, 41.13],
  ["Şırnak", 37.52, 42.46], ["Bartın", 41.64, 32.34], ["Ardahan", 41.11, 42.7],
  ["Iğdır", 39.92, 44.05], ["Yalova", 40.66, 29.28], ["Karabük", 41.2, 32.63],
  ["Kilis", 36.72, 37.12], ["Osmaniye", 37.07, 36.25], ["Düzce", 40.84, 31.16],
];

export const provinces = new Map<string, Location>(
  centres.map(([city, lat, lon]) => [normalize(city), { city, lat, lon }]),
);

export function province(city?: string) {
  return provinces.get(normalize(city ?? ""));
}
