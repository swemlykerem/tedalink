import { Breadcrumbs, Card, PageHeader } from "@/components/ui";

const home = "Ana sayfa";
const title = "KVKK aydınlatma metni";
const sections = [
  {
    id: "kayitlar",
    title: "Hangi verileri işliyoruz?",
    content: (
      <>
        <p>Firmaların sipariş, sevk ve teslim tarihlerini, sipariş ve kabul miktarlarını, irsaliye ve fatura miktarlarını, kalite kontrol sonuçlarını ve ret miktarlarını elektronik ortamda topluyoruz. Kaynaklarımız firma kayıtları ve panele girilen talep, yanıt ve itirazlardır.</p>
        <p>Bir kişiyi belirleyen iletişim ve kullanıcı bilgileri kişisel veridir. Şahıs işletmesinin tedarikçi puanını da kişisel veri olarak ele alıyoruz.</p>
      </>
    ),
  },
  {
    id: "amac",
    title: "İşleme amaçları ve hukuki sebepler",
    content: (
      <>
        <p>Teslimatları takip etmek, gecikme riskini ölçmek, tedarikçileri puanlamak ve alternatif önermek için bu kayıtları kullanıyoruz. Müsaitlik talebini seçtiğin tedarikçiye iletiyoruz.</p>
        <p>6698 sayılı Kişisel Verilerin Korunması Kanunu’nun (KVKK) 5. maddesi uyarınca, taraf olduğun sözleşmeyi kurmak veya yerine getirmek için gerekli bilgileri işliyoruz. İtirazlarda bir hakkın kurulması, kullanılması veya korunması için zorunlu kayıtları kullanıyoruz.</p>
        <p>Tedarik riskini değerlendirmek için gerekli kişisel verileri, temel hak ve özgürlüklerine zarar vermemek koşuluyla meşru menfaate dayanarak işliyoruz.</p>
      </>
    ),
  },
  {
    id: "veri",
    title: "Veri paylaşım ilkeleri",
    content: (
      <>
        <p>Rekabeti korumak için bir firmanın fiyatlarını, alım hacmini ve kimden ne aldığını hiçbir zaman başka bir firmaya göstermiyoruz.</p>
        <p>Ağ puanını yalnızca en az 3 farklı alıcının tamamlanmış teslimatları varsa gösteriyoruz. Ağda alıcı bazında kayıtlar yerine toplu puan, müsaitlik bilgisi ve tahmini teslim süresi yer alır.</p>
        <p>Tedarikçi kendi puanını ve dayandığı teslimatları inceleyebilir. Hatalı kayda panelden itiraz edebilir.</p>
      </>
    ),
  },
  {
    id: "aktarim",
    title: "Yurt dışına aktarım",
    content: (
      <>
        <p>Yapay zekâ açıkken talebini anlamak ve sonucu açıklamak için yurt dışındaki hizmet sağlayıcılara (yapay zekâ aracısı ve model sağlayıcısı) yalnızca maskelenmiş metin gönderiyoruz. Telefon numaralarını ve e-posta adreslerini gizliyor, öneri açıklamasında tedarikçileri kodlarla belirtiyoruz. Talebine kişisel bilgi ekleme.</p>
        <p>Kişisel verilerin yurt dışına aktarılması gerekirse KVKK’nın 9. maddesindeki aktarım şartları sağlanmalıdır. Standart sözleşme kullanılırsa imzadan itibaren beş iş günü içinde Kişisel Verileri Koruma Kurumuna bildirilir.</p>
      </>
    ),
  },
  {
    id: "saklama",
    title: "Saklama süresi",
    content: (
      <p>Kişisel verileri ilgili mevzuatın öngördüğü süre boyunca, böyle bir süre yoksa işleme amacı için gereken süreyle sınırlı olarak saklıyoruz. İşleme gerekçeleri ortadan kalktığında verileri siliyor, yok ediyor veya anonim hâle getiriyoruz.</p>
    ),
  },
  {
    id: "haklar",
    title: "Hakların",
    content: (
      <>
        <p>KVKK’nın 11. maddesi kapsamında veri sorumlusuna başvurarak şu haklarını kullanabilirsin.</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Verilerinin işlenip işlenmediğini öğrenebilir, işlendiyse bilgi isteyebilirsin.</li>
          <li>İşleme amacını, amaca uygun kullanılıp kullanılmadığını ve verilerin yurt içinde veya dışında kimlere aktarıldığını öğrenebilirsin.</li>
          <li>Eksik veya yanlış bilgilerin düzeltilmesini, yasal koşullar oluştuğunda verilerinin silinmesini veya yok edilmesini isteyebilirsin. Bu işlemlerin verilerini alanlara bildirilmesini de talep edebilirsin.</li>
          <li>Yalnızca otomatik analizle aleyhine çıkan sonuca itiraz edebilirsin.</li>
          <li>Hukuka aykırı işleme nedeniyle uğradığın zararın giderilmesini isteyebilirsin.</li>
        </ul>
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <>
      <PageHeader title={title} trail={<Breadcrumbs items={[{ href: "/uretici", label: home }, { label: title }]} />} />
      <div className="mx-auto max-w-3xl space-y-5">
        {sections.map(({ id, title, content }) => (
          <Card key={id} title={title} id={id}>
            <div className="space-y-4 text-[15px]/7">{content}</div>
          </Card>
        ))}
      </div>
    </>
  );
}
