import { useEffect, useRef, useState } from 'react'
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { textoDoPdf, textoPorOcr } from '../leitura'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

// Transforma os arquivos da prova (PDFs e fotos) numa lista única de páginas
export function usePaginas(arquivos) {
  const [paginas, setPaginas] = useState(null)
  useEffect(() => {
    if (!arquivos) return
    let ativo = true
    ;(async () => {
      const lista = []
      for (const a of arquivos) {
        if (a.caminho.toLowerCase().endsWith('.pdf')) {
          const doc = await pdfjs.getDocument({ url: a.url }).promise
          for (let p = 1; p <= doc.numPages; p++) lista.push({ tipo: 'pdf', doc, p })
        } else {
          lista.push({ tipo: 'img', url: a.url })
        }
      }
      if (ativo) setPaginas(lista)
    })().catch((e) => { console.error("Falha ao abrir o original:", e); if (ativo) setPaginas([]) })
    return () => { ativo = false }
  }, [arquivos])
  return paginas
}

const limitar = (v) => Math.min(1, Math.max(0, v))

// Mostra uma página do original, com zoom, destaque da região da questão
// e seleção de área (para recortar figura ou marcar a região da questão)
export default function VisorOriginal({ paginas, pagina, onPagina, destaque, onAcao, temQuestao = true }) {
  const canvasRef = useRef(null)
  const rolagemRef = useRef(null)
  const [zoom, setZoom] = useState(1)
  const [selecionando, setSelecionando] = useState(false)
  const [inicio, setInicio] = useState(null)
  const [sel, setSel] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [status, setStatus] = useState('')

  const total = paginas?.length ?? 0
  const atual = Math.min(Math.max(1, pagina), Math.max(1, total))

  // Desenha a página
  useEffect(() => {
    if (!total) return
    const pg = paginas[atual - 1]
    const canvas = canvasRef.current
    const largura = (rolagemRef.current.clientWidth - 24) * zoom
    let cancelado = false
    let tarefa = null
    setSel(null)
    ;(async () => {
      if (pg.tipo === 'pdf') {
        const page = await pg.doc.getPage(pg.p)
        const base = page.getViewport({ scale: 1 })
        const vp = page.getViewport({ scale: (largura / base.width) * 2 })
        if (cancelado) return
        canvas.width = vp.width
        canvas.height = vp.height
        canvas.style.width = `${largura}px`
        tarefa = page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: vp })
        await tarefa.promise
      } else {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.src = pg.url
        await img.decode()
        if (cancelado) return
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        canvas.style.width = `${largura}px`
        canvas.getContext('2d').drawImage(img, 0, 0)
      }
      // Rola até a região da questão
      if (!cancelado && destaque) {
        const h = canvas.getBoundingClientRect().height
        rolagemRef.current.scrollTop = Math.max(0, destaque.y * h - 16)
      }
    })().catch(() => {})
    return () => { cancelado = true; tarefa?.cancel() }
  }, [paginas, atual, zoom, total]) // eslint-disable-line react-hooks/exhaustive-deps

  function posicao(e) {
    const r = canvasRef.current.getBoundingClientRect()
    return { x: limitar((e.clientX - r.left) / r.width), y: limitar((e.clientY - r.top) / r.height) }
  }
  function aoPressionar(e) {
    if (!selecionando) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setInicio(posicao(e))
    setSel(null)
  }
  function aoMover(e) {
    if (!inicio) return
    const p = posicao(e)
    setSel({ x: Math.min(inicio.x, p.x), y: Math.min(inicio.y, p.y), w: Math.abs(p.x - inicio.x), h: Math.abs(p.y - inicio.y) })
  }
  function aoSoltar() {
    setInicio(null)
    if (sel && (sel.w < 0.01 || sel.h < 0.005)) setSel(null)
  }

  function recortarCanvas(escala = 1) {
    const c = canvasRef.current
    const sx = Math.round(sel.x * c.width), sy = Math.round(sel.y * c.height)
    const sw = Math.round(sel.w * c.width), sh = Math.round(sel.h * c.height)
    const o = document.createElement('canvas')
    o.width = sw * escala
    o.height = sh * escala
    const ctx = o.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, o.width, o.height)
    ctx.drawImage(c, sx, sy, sw, sh, 0, 0, o.width, o.height)
    return o
  }

  // Lê o texto da área: do próprio PDF se houver; senão, por OCR
  async function lerTexto() {
    const pg = paginas[atual - 1]
    if (pg.tipo === 'pdf') {
      setStatus('Lendo o texto do PDF…')
      const texto = await textoDoPdf(await pg.doc.getPage(pg.p), sel)
      if (texto.replace(/\s/g, '').length >= 15) return texto
    }
    setStatus('Reconhecendo o texto da imagem (a primeira leitura baixa o leitor e demora um pouco)…')
    const c = recortarCanvas(1)
    const escala = c.width < 1400 ? Math.min(3, 1400 / c.width) : 1
    return textoPorOcr(escala > 1 ? recortarCanvas(escala) : c, (p) => setStatus(`Reconhecendo o texto… ${p}%`))
  }

  async function agir(tipo) {
    setOcupado(true)
    try {
      const extra = {}
      if (tipo === 'figura') extra.blob = await new Promise((ok) => recortarCanvas().toBlob(ok, 'image/png'))
      if (tipo === 'ler' || tipo === 'ler-nova') extra.texto = await lerTexto()
      await onAcao(tipo, { pagina: atual, recorte: sel, ...extra })
      setSel(null)
      setSelecionando(false)
    } catch (e) {
      console.error(e)
      setStatus('Não foi possível ler essa área.')
      setOcupado(false)
      return
    }
    setStatus('')
    setOcupado(false)
  }

  const caixa = (r) => ({ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` })

  return (
    <div className="visor">
      <div className="visor-barra">
        <button className="secundario" disabled={atual <= 1} onClick={() => onPagina(atual - 1)}>‹</button>
        <span>Página {total ? atual : '–'} de {total || '–'}</span>
        <button className="secundario" disabled={atual >= total} onClick={() => onPagina(atual + 1)}>›</button>
        <span className="espaco" />
        <button className="secundario" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>−</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button className="secundario" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>+</button>
        <button className={selecionando ? '' : 'secundario'} onClick={() => { setSelecionando(!selecionando); setSel(null) }}>
          {selecionando ? 'Selecionando…' : 'Selecionar área'}
        </button>
      </div>
      {selecionando && !sel && <p className="visor-dica">Arraste sobre a página para selecionar a questão inteira (para ler) ou só uma figura.</p>}
      {sel && (
        <div className="visor-dica">
          <button disabled={ocupado || !temQuestao} onClick={() => agir('ler')} title="Lê a área e preenche as caixas da questão aberta">Ler e preencher</button>
          <button disabled={ocupado} className="secundario" onClick={() => agir('ler-nova')} title="Lê a área e cria uma nova questão com ela">Ler como nova questão</button>
          <button disabled={ocupado || !temQuestao} className="secundario" onClick={() => agir('figura')}>Usar como figura</button>
          <button disabled={ocupado || !temQuestao} className="secundario" onClick={() => agir('regiao')}>Só marcar região</button>
          <button className="link" disabled={ocupado} onClick={() => setSel(null)}>cancelar</button>
        </div>
      )}
      {status && <p className="visor-dica">{status}</p>}
      <div className="visor-rolagem" ref={rolagemRef}>
        {paginas === null && <p className="sutil">Carregando o original…</p>}
        {paginas?.length === 0 && <p className="sutil">Esta prova não tem arquivo original.</p>}
        <div
          className={`visor-pagina ${selecionando ? 'mira' : ''}`}
          onPointerDown={aoPressionar} onPointerMove={aoMover} onPointerUp={aoSoltar}
        >
          <canvas ref={canvasRef} />
          {destaque && destaque.pagina === atual && destaque.recorte && <div className="regiao" style={caixa(destaque.recorte)} />}
          {sel && <div className="selecao" style={caixa(sel)} />}
        </div>
      </div>
    </div>
  )
}
