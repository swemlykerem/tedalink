import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Breadcrumbs, Card, PageHeader } from "@/components/ui";
import { assistantName } from "@/features/assistant/messages";

const title = "Yardım merkezi";
const home = "Ana sayfa";
const indexTitle = "Bu sayfada";
const sections = [
  {
    id: "oneri",
    title: "Öneri nasıl sıralanır?",
    content: (
      <>
        <p>{assistantName}, aradığın malzemeyi sunan tedarikçilerden değiştirmek istediğin firmayı çıkarır. Kalanları üç gruba ayırır.</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Önce onayı tam olan veya onay gerektirmeyen, kapasite eksiği bilinmeyenler gelir.</li>
          <li>Ardından müşteri onayı gerekenler gelir. Düğme, fermuar, kumaş boyama veya denim yıkama için tedarikçi değiştirmeden önce müşteri onayını kontrol et.</li>
          <li>Kapasitesi yetersiz olanlar en sonda yer alır.</li>
        </ol>
        <p className="rounded-lg bg-paper p-4 font-medium text-ink">
          Beklenen toplam maliyet = malzeme bedeli + nakliye + beklenen hat duruşu maliyeti
        </p>
        <p>Her grupta en düşük toplam maliyet ilk sırada. Beklenen gecikme gününü ayarlardaki günlük duruş maliyetiyle çarparız. Beklersen oluşacak duruş maliyetini de ayrı gösteririz.</p>
        <p>Malzeme bedelini firmanın o tedarikçiden aldığı son fiyata göre hesaplarız. Fiyat bilinmiyorsa sıralamada aynı talep için bilinen en yüksek malzeme bedelini kullanırız. Toplam yerine “Teklif gerekli” görürsün.</p>
        <p>Haftalık kapasite beyanı sevk sözü değildir. Tedarikçi istediğin miktarı teyit ederse teslim tahmini için bildirdiği sevk tarihini, geçmiş sevk gecikmelerini ve taşıma süresini kullanırız.</p>
      </>
    ),
    href: "/assistant", action: "Alternatif bul",
  },
  {
    id: "puan",
    title: "Puan nasıl hesaplanır?",
    content: (
      <>
        <p>100 üzerinden verilen puanda yalnızca tamamlanan teslimatlar kullanılır. Yorumlar puanı etkilemez.</p>
        <ul className="space-y-2">
          <li><strong>%40 zamanında teslim.</strong> Ürün söz verilen gün veya daha önce geldi mi?</li>
          <li><strong>%20 gecikme.</strong> Ortalama gecikme arttıkça puan düşer. Erken teslim, başka bir teslimatın gecikmesini silmez.</li>
          <li><strong>%20 miktar doğruluğu.</strong> Sipariş, irsaliye, kabul ve fatura miktarları aynı mı?</li>
          <li><strong>%20 kalite kabulü.</strong> Teslim alınan miktarın ne kadarı kontrolden geçti?</li>
        </ul>
        <p>Az kayıt varsa tek bir teslimatın etkisini sınırlamak için oranları beş teslimat ağırlığındaki başlangıç değerine yaklaştırırız. Kayıt arttıkça gerçek sonuçlar daha belirleyici olur.</p>
        <p>Senin puanın firmanın teslimatlarına dayanır. Ağ puanı için en az 3 farklı alıcının teslimatı gerekir. Tedarikçi, puanına esas olan kayıtları inceleyip yanlış kayda itiraz edebilir.</p>
      </>
    ),
    href: "/suppliers", action: "Tedarikçi puanlarını gör",
  },
  {
    id: "talep",
    title: "Talep sepeti ve müsaitlik talebi",
    content: (
      <>
        <p>Seçtiğin teklifleri sepete ekle. Miktarı ve ihtiyaç tarihini kontrol edip taleplerini gönder.</p>
        <p><strong>Müsaitlik talebi sipariş oluşturmaz.</strong> Tedarikçiye ne kadar ürünü hangi gün sevk edebileceğini sorar. Sevk tarihi, ürünün yola çıkacağı gündür.</p>
      </>
    ),
    href: "/sepet", action: "Talep sepetini aç",
  },
  {
    id: "tedarikci",
    title: "Tedarikçi paneli",
    content: (
      <p>Gelen talebi aç. Karşılayabileceğin miktarı ve sevk tarihini bildir veya talebi reddet. Puanını incelemek için teslimat kayıtlarına bak. Bir hata görürsen ilgili siparişi seçip itiraz nedenini yaz.</p>
    ),
    href: "/tedarikci", action: "Tedarikçi paneline git",
  },
  {
    id: "yapay-zeka",
    title: "Yapay zekâ ne yapar?",
    content: (
      <>
        <p>Yapay zekâ cümlenden malzemeyi, miktarı ve tarihi çıkarır. Sonucu kısa bir metinle açıklar. Sayıları ve sıralamayı portal, kayıtlara ve hesaplama kurallarına göre belirler.</p>
        <p>Gönderimden önce e-posta adreslerini ve telefon numaralarını maskeleriz. Öneriyi açıklarken tedarikçi adları yerine kod kullanırız. Cümlene kişisel bilgi ekleme.</p>
        <p>Bağlantı yoksa {assistantName} yerleşik kurallarla ve hazır açıklamalarla çalışır.</p>
      </>
    ),
    href: "/kvkk#veri", action: "Veri paylaşım ilkelerini oku",
  },
];

export default function HelpPage() {
  return (
    <>
      <PageHeader title={title} trail={<Breadcrumbs items={[{ href: "/uretici", label: home }, { label: title }]} />} />
      <div className="grid items-start gap-6 lg:grid-cols-[18rem_1fr] lg:gap-10">
        <nav aria-label={indexTitle} className="rounded-xl border border-line bg-paper p-5 lg:sticky lg:top-6">
          <h2 className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">{indexTitle}</h2>
          <ol className="mt-3 divide-y divide-line text-sm">
            {sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="block py-3 underline-offset-4 hover:underline">{section.title}</a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="min-w-0 space-y-5">
          {sections.map(({ id, title, content, href, action }) => (
            <Card key={id} id={id} title={title}>
              <div className="max-w-prose space-y-4 text-[15px]/7">{content}</div>
              <Link className="mt-5 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4" href={href}>
                {action}<ArrowUpRight aria-hidden size={15} />
              </Link>
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}
