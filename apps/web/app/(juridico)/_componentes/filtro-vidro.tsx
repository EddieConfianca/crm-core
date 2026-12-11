/**
 * Filtro SVG de refração do vidro líquido (E10), usado em backdrop-filter: url(#vidro-refracao).
 * Só Chrome e Edge aplicam; os outros navegadores ficam só com o desfoque.
 */
export function FiltroVidro() {
  return (
    <svg aria-hidden width="0" height="0" className="pointer-events-none absolute">
      <filter id="vidro-refracao">
        <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves={2} seed={4} />
        <feDisplacementMap
          in="SourceGraphic"
          scale={18}
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </svg>
  )
}
