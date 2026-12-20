// Every word the sidebar assistant's frame shows; the answers come from the API.
export const chatMessages = {
  open: "Asistana sor",
  close: "Asistanı kapat",
  title: "Tedalink Asistan",
  subtitle: "Siparişlerini ve tedarikçilerini Tedarik Asistanı'na sor.",
  supplierSubtitle: "Puanın, talepler ve itirazlar hakkında sor.",
  placeholder: "Sorunu yaz…",
  send: "Gönder",
  thinking: "Bakıyorum…",
  clear: "Yeni sohbet",
  failed: "Cevap alınamadı. Biraz sonra tekrar dene.",
  rulesNote: "Bu yanıtı kayıtlarından kurallarla hazırladım.",
  privacy: "Kişisel bilgi yazma. Asistan işlem yapmaz; seni ilgili sayfaya yönlendirir.",
  you: "Sen",
  assistant: "Asistan",
  buyerSuggestions: [
    "Dikkat isteyen siparişlerim neler?",
    "23 Aralık'a 2.000 koli kim yetiştirir?",
    "Marmara Koli'nin puanı kaç?",
    "Taleplerime cevap geldi mi?",
  ],
  supplierSuggestions: ["Puanım neden bu?", "Bekleyen talep var mı?", "İtiraz nasıl açarım?"],
} as const;
