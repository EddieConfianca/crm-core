'use client'

import {
  Camera,
  Check,
  Download,
  FileText,
  Lock,
  MapPin,
  PenLine,
  RotateCcw,
  User,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
// Fonte da assinatura digitada (OFL, arquivo no próprio pacote: sem baixar do Google).
import '@fontsource/dancing-script/latin-500.css'
import '@fontsource/dancing-script/latin-ext-500.css'
import { tema, variaveisDoTema } from '@/lib/tema'
import { cn } from '@/lib/utils'
import { botaoContorno, botaoGrafite } from './pecas'

// Página do cliente (/a/:token), passo a passo da prancha "Assinatura · cliente no celular".
// Sem sessão: tudo pela API pública, que acha o envio pelo token.

interface Estado {
  escritorio: { nome: string; sigla: string; cor: string; logo: string | null }
  documento: { titulo: string }
  signatario: { nome: string }
  passo:
    'ler' | 'codigo' | 'selfie' | 'nome' | 'revisar' | 'pronto' | 'govbr' | 'expirado' | 'cancelado'
  passos: string[]
  opcoes: {
    whatsapp: boolean
    email: boolean
    selfie: boolean
    localizacao: boolean
    govbr: boolean
  }
  destino: { whatsapp: string | null; email: string | null }
  emailDisponivel: boolean
  codigo: { enviadoEm: string | null; esperaS: number; canal: string | null }
  resumo: { codigo: string | null; selfie: boolean; local: string | null; nome: string | null }
  assinadoEm: string | null
  codigoVerificacao: string | null
  pdfAssinado: boolean
}

class ErroPublico extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

async function chamar(token: string, corpo?: Record<string, unknown>): Promise<Estado> {
  const r = await fetch(`/api/publico/assinatura/${encodeURIComponent(token)}`, {
    method: corpo ? 'POST' : 'GET',
    headers: corpo ? { 'content-type': 'application/json' } : undefined,
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: 'no-store',
  })
  const j = await r.json().catch(() => null)
  if (!r.ok) throw new ErroPublico(r.status, j?.error?.message ?? 'Algo deu errado. Tente de novo.')
  return j as Estado
}

function dataHora(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
    .format(new Date(iso))
    .replace(',', ' às')
}

// ---------------------------------------------------------------- moldura

function Moldura({
  estado,
  children,
  rodape,
}: {
  estado: Estado | null
  children: React.ReactNode
  rodape?: React.ReactNode
}) {
  const t = tema(estado?.escritorio.cor)
  const css = `:root{${Object.entries(variaveisDoTema(t))
    .map(([k, v]) => `${k}:${v}`)
    .join(';')}}`
  return (
    <div className="flex min-h-dvh justify-center bg-white sm:items-center sm:bg-[#EEEEF2] sm:p-6">
      <style>{css}</style>
      <main className="flex min-h-dvh w-full max-w-[440px] flex-col bg-white sm:min-h-[680px] sm:rounded-[32px] sm:border sm:border-[#E2E1E8] sm:shadow-[0_24px_50px_-24px_rgba(18,18,22,.35)]">
        <header className="flex items-center gap-2 border-b border-[#EFEEF3] px-4 pt-3 pb-2.5">
          {estado?.escritorio.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={estado.escritorio.logo}
              alt=""
              className="size-[26px] rounded-[9px] object-cover"
            />
          ) : (
            <span className="gradiente-marca flex size-[26px] items-center justify-center rounded-[9px] font-display text-xs font-semibold">
              {estado?.escritorio.sigla ?? ''}
            </span>
          )}
          <span className="flex-1 text-xs font-semibold">{estado?.escritorio.nome ?? ''}</span>
          <Lock className="size-3.5 text-[#8A8994]" aria-label="Conexão segura" />
        </header>
        <div className="flex flex-1 flex-col gap-3 p-4">{children}</div>
        {rodape && <div className="flex flex-col gap-2 px-4 pt-3 pb-4">{rodape}</div>}
      </main>
    </div>
  )
}

function Progresso({ total, atual }: { total: number; atual: number }) {
  return (
    <div className="flex gap-1" aria-label={`Passo ${atual + 1} de ${total}`}>
      {Array.from({ length: total }, (_, k) => (
        <span
          key={k}
          className={cn('h-1 flex-1 rounded-full', k <= atual ? 'bg-primary' : 'bg-[#E7E6EC]')}
        />
      ))}
    </div>
  )
}

function Titulo({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div>
      <h1 className="font-display text-[19px] leading-tight font-semibold">{children}</h1>
      {sub && <p className="mt-1.5 text-[12.5px] leading-normal text-[#6B6A75]">{sub}</p>}
    </div>
  )
}

function Erro({ texto }: { texto: string | null }) {
  if (!texto) return null
  return (
    <p role="alert" className="rounded-[12px] bg-[#FFF7ED] px-3 py-2 text-[12.5px] text-[#C2410C]">
      {texto}
    </p>
  )
}

// ---------------------------------------------------------------- passos

function PassoLer(p: PropsPasso) {
  const { e, token, fazer } = p
  const [aceito, setAceito] = useState(false)
  return (
    <Quadro
      p={p}
      corpo={
        <>
          <Titulo sub={`Enviado por ${e.escritorio.nome} para ${e.signatario.nome}.`}>
            {e.documento.titulo}
          </Titulo>
          <a
            href={`/api/publico/assinatura/${token}/pdf`}
            target="_blank"
            rel="noreferrer"
            className="group relative flex flex-1 flex-col gap-1.5 rounded-[14px] border border-[#E7E6EC] bg-[#F7F6FA] p-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            aria-label="Abrir o documento completo (PDF)"
          >
            {[70, 95, 90, 98, 60, 92, 85, 97, 40, 88, 94, 72].map((w, i) => (
              <span key={i} className="h-1.5 rounded bg-[#E4E2EA]" style={{ width: `${w}%` }} />
            ))}
            <span className="absolute inset-x-3 bottom-3 flex items-center justify-center gap-2 rounded-full bg-white/90 py-2 text-[12.5px] font-medium shadow-sm group-hover:bg-white">
              <FileText className="size-4" /> Ler o documento completo
            </span>
          </a>
          <label className="flex cursor-pointer items-start gap-2 text-xs leading-snug text-[#3F3E47]">
            <input
              type="checkbox"
              className="peer sr-only"
              checked={aceito}
              onChange={(x) => setAceito(x.target.checked)}
            />
            <span
              className={cn(
                'mt-px flex size-[18px] shrink-0 items-center justify-center rounded-[6px] border peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50',
                aceito ? 'border-[#121216] bg-[#121216] text-white' : 'border-[#B9B8C4] bg-white',
              )}
            >
              {aceito && <Check className="size-3" strokeWidth={3} />}
            </span>
            Li o documento e aceito assinar eletronicamente.
          </label>
        </>
      }
      rodape={
        <button
          type="button"
          className={cn(botaoGrafite, 'w-full')}
          disabled={!aceito}
          onClick={() => fazer({ acao: 'aceitar' })}
        >
          Continuar
        </button>
      }
    />
  )
}

function PassoCodigo(p: PropsPasso) {
  const { e, fazer, ocupado } = p
  const [digitos, setDigitos] = useState<string[]>(Array(6).fill(''))
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const [espera, setEspera] = useState(e.codigo.esperaS)
  const pediu = useRef(false)
  const canalPadrao: 'whatsapp' | 'email' = e.destino.whatsapp ? 'whatsapp' : 'email'

  useEffect(() => setEspera(e.codigo.esperaS), [e.codigo.esperaS, e.codigo.enviadoEm])
  useEffect(() => {
    if (espera <= 0) return
    const t = setTimeout(() => setEspera((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [espera])
  // Ao chegar no passo, manda o código pelo canal principal (uma vez).
  useEffect(() => {
    if (!e.codigo.enviadoEm && !pediu.current) {
      pediu.current = true
      void fazer({ acao: 'enviar_codigo', canal: canalPadrao })
    }
  }, [e.codigo.enviadoEm, canalPadrao, fazer])

  const codigo = digitos.join('')
  const destino =
    (e.codigo.canal ?? canalPadrao) === 'whatsapp'
      ? `no seu WhatsApp ${e.destino.whatsapp ?? ''}`
      : `no seu e-mail ${e.destino.email ?? ''}`
  const mudar = (i: number, v: string) => {
    const so = v.replace(/\D/g, '')
    if (so.length > 1) {
      const novo = so.slice(0, 6).split('')
      setDigitos([...novo, ...Array(6 - novo.length).fill('')])
      refs.current[Math.min(novo.length, 5)]?.focus()
      return
    }
    const d = [...digitos]
    d[i] = so
    setDigitos(d)
    if (so && i < 5) refs.current[i + 1]?.focus()
  }
  const mm = `${Math.floor(espera / 60)}:${String(espera % 60).padStart(2, '0')}`
  return (
    <Quadro
      p={p}
      corpo={
        <>
          <Titulo sub={`Mandamos um código de 6 números ${destino.trim()}.`}>
            Confirme que é você
          </Titulo>
          <div className="flex justify-between gap-1.5">
            {digitos.map((d, i) => (
              <input
                key={i}
                ref={(el) => {
                  refs.current[i] = el
                }}
                value={d}
                inputMode="numeric"
                autoComplete={i === 0 ? 'one-time-code' : 'off'}
                aria-label={`Dígito ${i + 1}`}
                onChange={(x) => mudar(i, x.target.value)}
                onKeyDown={(x) => {
                  if (x.key === 'Backspace' && !d && i > 0) refs.current[i - 1]?.focus()
                }}
                className="h-[52px] w-full min-w-0 rounded-[12px] border border-[#E7E6EC] text-center text-xl font-semibold outline-none focus:border-2 focus:border-primary"
              />
            ))}
          </div>
          <p className="text-xs text-[#6B6A75]">
            Não chegou?{' '}
            {espera > 0 ? (
              <span className="font-medium text-accent-foreground">Reenviar em {mm}</span>
            ) : (
              <button
                type="button"
                className="font-medium text-accent-foreground hover:underline"
                disabled={ocupado}
                onClick={() =>
                  fazer({ acao: 'enviar_codigo', canal: e.codigo.canal ?? canalPadrao })
                }
              >
                Reenviar
              </button>
            )}
            {e.emailDisponivel && (e.codigo.canal ?? canalPadrao) !== 'email' && (
              <>
                {' · '}
                <button
                  type="button"
                  className="font-medium text-accent-foreground hover:underline"
                  disabled={ocupado || espera > 0}
                  onClick={() => fazer({ acao: 'enviar_codigo', canal: 'email' })}
                >
                  Mandar por e-mail
                </button>
              </>
            )}
            {e.destino.whatsapp && e.codigo.canal === 'email' && (
              <>
                {' · '}
                <button
                  type="button"
                  className="font-medium text-accent-foreground hover:underline"
                  disabled={ocupado || espera > 0}
                  onClick={() => fazer({ acao: 'enviar_codigo', canal: 'whatsapp' })}
                >
                  Mandar no WhatsApp
                </button>
              </>
            )}
          </p>
        </>
      }
      rodape={
        <button
          type="button"
          className={cn(botaoGrafite, 'w-full')}
          disabled={codigo.length !== 6 || ocupado}
          onClick={() => fazer({ acao: 'validar_codigo', codigo })}
        >
          Confirmar
        </button>
      }
    />
  )
}

/** Reduz a foto para no máximo 720 px e JPEG 80% (fica leve no celular). */
function paraJpeg(fonte: CanvasImageSource, w: number, h: number): string {
  const esc = Math.min(1, 720 / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.round(w * esc)
  c.height = Math.round(h * esc)
  c.getContext('2d')!.drawImage(fonte, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.8)
}

function PassoSelfie(p: PropsPasso) {
  const { fazer, ocupado } = p
  const video = useRef<HTMLVideoElement>(null)
  const [foto, setFoto] = useState<string | null>(null)
  const [semCamera, setSemCamera] = useState(false)
  const [aoVivo, setAoVivo] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (foto) return
    let stream: MediaStream | null = null
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 } }, audio: false })
      .then((s) => {
        stream = s
        if (video.current) {
          video.current.srcObject = s
          void video.current
            .play()
            .then(() => setAoVivo(true))
            .catch(() => {})
        }
      })
      .catch(() => setSemCamera(true))
    if (!navigator.mediaDevices) setSemCamera(true)
    return () => stream?.getTracks().forEach((t) => t.stop())
  }, [foto])

  const tirar = () => {
    const v = video.current
    if (!v || !v.videoWidth) return arquivo.current?.click()
    setFoto(paraJpeg(v, v.videoWidth, v.videoHeight))
  }

  return (
    <Quadro
      p={p}
      corpo={
        <>
          <Titulo sub="Fica guardada com segurança e só serve de prova desta assinatura.">
            Tire uma selfie
          </Titulo>
          <div className="relative flex min-h-[220px] flex-1 items-center justify-center overflow-hidden rounded-[20px] bg-[#2A2A31]">
            {foto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={foto}
                alt="Sua selfie"
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              <video
                ref={video}
                playsInline
                muted
                className="absolute inset-0 size-full -scale-x-100 object-cover"
              />
            )}
            {!foto && (
              <span className="relative mb-[18px] flex h-[176px] w-[140px] items-center justify-center rounded-[50%] border-[3px] border-dashed border-white/70">
                {!aoVivo && <User className="size-16 text-white/45" strokeWidth={1.6} />}
              </span>
            )}
            {!foto && (
              <span className="absolute inset-x-0 bottom-2 bg-[#121216]/55 px-3 py-1 text-center text-[11px] text-white/80">
                {semCamera
                  ? 'Sem acesso à câmera: toque no botão para escolher uma foto'
                  : 'Rosto dentro do círculo'}
              </span>
            )}
          </div>
          <p className="text-[11px] leading-snug text-[#6B6A75]">
            Dado biométrico (LGPD): usamos só para comprovar a assinatura e guardamos cifrado.
          </p>
          <input
            ref={arquivo}
            type="file"
            accept="image/*"
            capture="user"
            className="hidden"
            onChange={(x) => {
              const f = x.target.files?.[0]
              if (!f) return
              const img = new Image()
              img.onload = () => setFoto(paraJpeg(img, img.naturalWidth, img.naturalHeight))
              img.src = URL.createObjectURL(f)
            }}
          />
        </>
      }
      rodape={
        foto ? (
          <div className="flex gap-2">
            <button
              type="button"
              className={cn(botaoContorno, 'flex-1')}
              onClick={() => setFoto(null)}
            >
              <RotateCcw /> Tirar outra
            </button>
            <button
              type="button"
              className={cn(botaoGrafite, 'flex-1')}
              disabled={ocupado}
              onClick={() => fazer({ acao: 'selfie', imagem: foto })}
            >
              Usar esta foto
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-label="Tirar foto"
            onClick={tirar}
            className="flex size-14 items-center justify-center self-center rounded-full border-4 border-[#E7E6EC] bg-[#121216] text-white outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Camera className="size-[22px]" />
          </button>
        )
      }
    />
  )
}

function Desenho({ aoMudar }: { aoMudar: (png: string | null) => void }) {
  const tela = useRef<HTMLCanvasElement>(null)
  const desenhando = useRef(false)
  const vazio = useRef(true)
  useEffect(() => {
    const c = tela.current!
    const r = c.getBoundingClientRect()
    c.width = r.width * 2
    c.height = r.height * 2
    const g = c.getContext('2d')!
    g.scale(2, 2)
    g.lineWidth = 2.4
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.strokeStyle = '#121216'
  }, [])
  const ponto = (x: React.PointerEvent) => {
    const r = tela.current!.getBoundingClientRect()
    return [x.clientX - r.left, x.clientY - r.top] as const
  }
  return (
    <div className="relative">
      <canvas
        ref={tela}
        aria-label="Área para desenhar a assinatura"
        className="h-[110px] w-full touch-none rounded-[14px] border border-dashed border-[#D9D7E1] bg-[#F7F6FA]"
        onPointerDown={(x) => {
          desenhando.current = true
          x.currentTarget.setPointerCapture(x.pointerId)
          const g = tela.current!.getContext('2d')!
          const [px, py] = ponto(x)
          g.beginPath()
          g.moveTo(px, py)
        }}
        onPointerMove={(x) => {
          if (!desenhando.current) return
          const g = tela.current!.getContext('2d')!
          const [px, py] = ponto(x)
          g.lineTo(px, py)
          g.stroke()
          vazio.current = false
        }}
        onPointerUp={() => {
          desenhando.current = false
          aoMudar(vazio.current ? null : tela.current!.toDataURL('image/png'))
        }}
      />
      <button
        type="button"
        className="absolute top-2 right-2 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#55545E] shadow-sm"
        onClick={() => {
          const c = tela.current!
          c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
          vazio.current = true
          aoMudar(null)
        }}
      >
        Limpar
      </button>
    </div>
  )
}

function PassoNome(p: PropsPasso) {
  const { e, fazer, ocupado } = p
  const [modo, setModo] = useState<'digitar' | 'desenhar'>('digitar')
  const [nome, setNome] = useState(e.resumo.nome ?? e.signatario.nome)
  const [desenho, setDesenho] = useState<string | null>(null)
  const [pegandoLocal, setPegandoLocal] = useState(false)

  const continuar = async () => {
    const base = { acao: 'nome', nome, ...(modo === 'desenhar' && desenho ? { desenho } : {}) }
    if (!e.opcoes.localizacao || !navigator.geolocation) return fazer(base)
    setPegandoLocal(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPegandoLocal(false)
        void fazer({
          ...base,
          localizacao: {
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            precisao: Math.round(p.coords.accuracy),
          },
        })
      },
      () => {
        setPegandoLocal(false)
        void fazer({ ...base, localizacao: { negado: true } })
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    )
  }

  return (
    <Quadro
      p={p}
      corpo={
        <>
          <Titulo>Sua assinatura</Titulo>
          <div
            role="tablist"
            aria-label="Como assinar"
            className="flex gap-1.5 rounded-full bg-[#F4F3F7] p-1"
          >
            {(['digitar', 'desenhar'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={modo === m}
                onClick={() => setModo(m)}
                className={cn(
                  'flex-1 rounded-full py-[7px] text-xs',
                  modo === m
                    ? 'bg-white font-medium shadow-[0_2px_6px_-3px_rgba(0,0,0,.25)]'
                    : 'text-[#6B6A75]',
                )}
              >
                {m === 'digitar' ? 'Digitar' : 'Desenhar'}
              </button>
            ))}
          </div>
          <input
            aria-label="Nome completo"
            value={nome}
            onChange={(x) => setNome(x.target.value)}
            autoComplete="name"
            className="rounded-[14px] border border-[#E7E6EC] px-3 py-2.5 text-sm outline-none focus:border-primary"
          />
          {modo === 'digitar' ? (
            <div
              aria-hidden
              className="flex h-[70px] items-center justify-center overflow-hidden rounded-[14px] border border-dashed border-[#D9D7E1] bg-[#F7F6FA] px-3 text-[32px] font-medium text-[#121216]"
              style={{
                fontFamily: "'Dancing Script', cursive",
              }}
            >
              {nome || ' '}
            </div>
          ) : (
            <Desenho aoMudar={setDesenho} />
          )}
          {e.opcoes.localizacao && (
            <div className="flex gap-2.5 rounded-[16px] bg-accent p-3">
              <MapPin className="size-[18px] shrink-0 text-accent-foreground" />
              <p className="text-xs leading-snug text-[#3F3E47]">
                <strong className="text-[#121216]">Permitir localização?</strong>
                <br />
                Ajuda a provar onde foi assinado. Pode negar.
              </p>
            </div>
          )}
        </>
      }
      rodape={
        <button
          type="button"
          className={cn(botaoGrafite, 'w-full')}
          disabled={
            ocupado || pegandoLocal || nome.trim().length < 3 || (modo === 'desenhar' && !desenho)
          }
          onClick={continuar}
        >
          {pegandoLocal ? 'Pegando a localização…' : 'Continuar'}
        </button>
      }
    />
  )
}

function PassoRevisar(p: PropsPasso) {
  const { e, fazer, ocupado } = p
  const linhas: [string, string][] = [
    ['Documento', e.documento.titulo],
    ['Nome', e.resumo.nome ?? e.signatario.nome],
  ]
  if (e.resumo.codigo) linhas.push(['Código', `${e.resumo.codigo} ✓`])
  if (e.resumo.selfie) linhas.push(['Selfie', '✓'])
  if (e.opcoes.localizacao) linhas.push(['Local', e.resumo.local ?? 'Não informado'])
  return (
    <Quadro
      p={p}
      corpo={
        <>
          <Titulo sub="Ao tocar em Assinar, você concorda com o conteúdo do documento.">
            Tudo certo?
          </Titulo>
          <dl>
            {linhas.map(([a, b]) => (
              <div
                key={a}
                className="flex justify-between gap-3 border-t border-[#EFEEF3] py-2 text-[12.5px]"
              >
                <dt className="text-[#6B6A75]">{a}</dt>
                <dd className="text-right font-medium">{b}</dd>
              </div>
            ))}
          </dl>
          <div className="flex-1" />
          <p className="text-[11px] leading-snug text-[#6B6A75]">
            Registramos data, hora, IP e aparelho para o certificado.
          </p>
        </>
      }
      rodape={
        <button
          type="button"
          className={cn(botaoGrafite, 'w-full')}
          disabled={ocupado}
          onClick={() => fazer({ acao: 'assinar' })}
        >
          <PenLine /> {ocupado ? 'Assinando…' : 'Assinar'}
        </button>
      }
    />
  )
}

function PassoPronto(p: PropsPasso) {
  const { e, token } = p
  const final = e.pdfAssinado
  return (
    <Quadro
      p={p}
      corpo={
        <div className="flex flex-1 flex-col items-center justify-center gap-3.5 text-center">
          <span className="flex size-[72px] items-center justify-center rounded-full bg-[#DCFCE7] text-[#166534]">
            <Check className="size-9" strokeWidth={2.5} />
          </span>
          <Titulo
            sub={
              <>
                {e.assinadoEm ? `${dataHora(e.assinadoEm)}. ` : ''}
                {final
                  ? e.opcoes.whatsapp
                    ? 'Mandamos uma cópia no seu WhatsApp.'
                    : 'Baixe a sua cópia abaixo.'
                  : 'O escritório assina em seguida e a cópia chega no seu WhatsApp.'}
              </>
            }
          >
            Documento assinado
          </Titulo>
          {e.codigoVerificacao && (
            <div className="rounded-[10px] bg-[#F4F3F7] px-2.5 py-2 font-mono text-[11px] text-[#6B6A75]">
              Código de verificação
              <br />
              <strong className="text-[13px] text-[#121216]">{e.codigoVerificacao}</strong>
            </div>
          )}
        </div>
      }
      rodape={
        final ? (
          <a className={cn(botaoContorno, 'w-full')} href={`/api/publico/assinatura/${token}/pdf`}>
            <Download /> Baixar PDF assinado
          </a>
        ) : undefined
      }
    />
  )
}

interface PropsPasso {
  e: Estado
  token: string
  fazer: (corpo: Record<string, unknown>) => Promise<void>
  ocupado: boolean
  erro: string | null
}

/** Moldura de um passo: barra de progresso, conteúdo, erro e botão do rodapé. */
function Quadro({
  p,
  corpo,
  rodape,
}: {
  p: PropsPasso
  corpo: React.ReactNode
  rodape?: React.ReactNode
}) {
  const indice = p.e.passos.indexOf(p.e.passo)
  return (
    <Moldura estado={p.e} rodape={rodape}>
      {p.e.passo !== 'pronto' && (
        <Progresso total={p.e.passos.length} atual={Math.max(indice, 0)} />
      )}
      {corpo}
      <Erro texto={p.erro} />
    </Moldura>
  )
}

// ---------------------------------------------------------------- tela

export function TelaAssinatura({ token }: { token: string }) {
  const [e, setE] = useState<Estado | null>(null)
  const [erroFatal, setErroFatal] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const abriu = useRef(false)

  useEffect(() => {
    chamar(token)
      .then((x) => {
        setE(x)
        if (!abriu.current) {
          abriu.current = true
          void chamar(token, { acao: 'abrir' }).catch(() => {})
        }
      })
      .catch((x: ErroPublico) => setErroFatal(x.message))
  }, [token])

  const fazer = useCallback(
    async (corpo: Record<string, unknown>) => {
      setOcupado(true)
      setErro(null)
      try {
        setE(await chamar(token, corpo))
      } catch (x) {
        setErro((x as Error).message)
        if ((x as ErroPublico).status === 409) setE(await chamar(token).catch(() => e))
      } finally {
        setOcupado(false)
      }
    },
    [token, e],
  )

  if (erroFatal)
    return (
      <Moldura estado={null}>
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
          <Titulo sub="Confira se o link está completo ou peça um novo ao escritório.">
            {erroFatal}
          </Titulo>
        </div>
      </Moldura>
    )
  if (!e)
    return (
      <Moldura estado={null}>
        <div className="flex flex-1 items-center justify-center text-sm text-[#6B6A75]">
          Carregando…
        </div>
      </Moldura>
    )
  if (e.passo === 'expirado' || e.passo === 'cancelado')
    return (
      <Moldura estado={e}>
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
          <Titulo sub="Fale com o escritório para receber um novo link.">
            {e.passo === 'expirado' ? 'Este link venceu' : 'Este envio foi cancelado'}
          </Titulo>
        </div>
      </Moldura>
    )

  return <Passo e={e} token={token} fazer={fazer} ocupado={ocupado} erro={erro} />
}

function Passo(p: PropsPasso) {
  // key: cada passo monta do zero (estado do passo anterior não vaza).
  switch (p.e.passo) {
    case 'ler':
      return <PassoLer key="ler" {...p} />
    case 'codigo':
      return <PassoCodigo key="codigo" {...p} />
    case 'selfie':
      return <PassoSelfie key="selfie" {...p} />
    case 'nome':
      return <PassoNome key="nome" {...p} />
    case 'revisar':
      return <PassoRevisar key="revisar" {...p} />
    default:
      return <PassoPronto key="pronto" {...p} />
  }
}
