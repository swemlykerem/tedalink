const brand = {
  label: "Tedalink",
  heading: "Üretimden teslimata",
  accent: "aynı sayfada.",
  text: "Talebini paylaş, teklifleri karşılaştır ve teslimatları ekibinle birlikte takip et.",
};

export function BrandPanel() {
  return (
    <aside className="banner-grid hidden overflow-hidden rounded-2xl border border-line bg-white lg:block">
      <div className="p-10 pb-4 xl:p-12 xl:pb-4">
        <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">{brand.label}</p>
        <p className="mt-6 font-display text-4xl/[1.16] tracking-tight xl:text-[40px]">
          {brand.heading} <span className="block text-accent">{brand.accent}</span>
        </p>
        <p className="mt-4 max-w-xs text-[15px]/6 text-muted">{brand.text}</p>
      </div>
      <svg viewBox="0 0 500 260" fill="none" stroke="currentColor" strokeWidth="1.7"
        strokeLinejoin="round" strokeLinecap="round" aria-hidden className="w-full">
        <path d="M-10 193h520M50 221h100m-60 10h35m216-10h118" strokeWidth="1" />
        <g fill="white">
          <path d="M95 137l5-102h22l5 102M143 137l4-83h20l4 83" />
          <path d="M100 47h22m-23 9h24m24 10h20m-20 8h20" />
          <path d="M32 193v-70l73-39v39l73-39v39l73-39v109Z" />
          <path d="M251 193v-70h155v70Z" />
          <path d="M265 193v-51h72v51Z" className="fill-paper" />
          <path d="M265 151h72m-72 9h72m-72 9h72m-72 9h72" />
          {[48, 121, 194].map((x) => (
            <g key={x} transform={`translate(${x} 140)`}>
              <path d="M0 0h41v26H0z" className="fill-accent-soft" />
              <path d="M0 13h41M14 0v26M28 0v26" />
            </g>
          ))}
        </g>
        <path d="M182 60h88q32 0 32 30v12m36 1h92V63" strokeDasharray="3 6" className="text-accent" />
        <g className="text-accent">
          <circle cx="430" cy="51" r="6" fill="currentColor" />
          <circle cx="430" cy="51" r="12" />
          <circle cx="302" cy="103" r="5" fill="currentColor" />
        </g>
        <path d="M310 200v-64h98v64Z" className="fill-accent" />
        <path d="M408 152h30l19 25v23h-49Z" fill="white" />
        <path d="M418 160h16l12 17h-28Z" className="fill-accent-soft" />
        <path d="M338 168h38m-10-10 10 10-10 10" stroke="white" strokeWidth="3" />
        <path d="M282 187h20m-10-8h10m-4 21h12" />
        {[332, 430].map((x) => (
          <g key={x}>
            <circle cx={x} cy="200" r="12" fill="white" />
            <circle cx={x} cy="200" r="5" fill="currentColor" />
          </g>
        ))}
      </svg>
    </aside>
  );
}
