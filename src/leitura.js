// Leitura automática de uma área selecionada no original e montagem das caixas

// ---------------------------------------------------------------
// 1) PDF digital: pega o texto que já existe no arquivo
// ---------------------------------------------------------------
export async function textoDoPdf(page, sel) {
  const vp = page.getViewport({ scale: 1 })
  const { items } = await page.getTextContent()
  const pedacos = []
  for (const it of items) {
    if (!it.str?.trim()) continue
    const [x, yBase] = vp.convertToViewportPoint(it.transform[4], it.transform[5])
    const alt = Math.abs(it.transform[3]) || it.height || 10
    const nx = x / vp.width
    const ny = (yBase - alt / 2) / vp.height
    if (nx >= sel.x - 0.005 && nx <= sel.x + sel.w && ny >= sel.y && ny <= sel.y + sel.h) {
      pedacos.push({ x, y: yBase, alt, larg: it.width, str: it.str })
    }
  }
  if (!pedacos.length) return ''

  // Agrupa em linhas pela altura
  pedacos.sort((a, b) => a.y - b.y || a.x - b.x)
  const linhas = []
  for (const p of pedacos) {
    const l = linhas[linhas.length - 1]
    if (l && Math.abs(l.y - p.y) < p.alt * 0.5) l.itens.push(p)
    else linhas.push({ y: p.y, alt: p.alt, itens: [p] })
  }

  // Monta o texto; um espaço vertical grande vira quebra de parágrafo
  let texto = ''
  linhas.forEach((l, i) => {
    l.itens.sort((a, b) => a.x - b.x)
    let s = ''
    l.itens.forEach((it, j) => {
      const ant = l.itens[j - 1]
      if (ant && it.x - (ant.x + ant.larg) > it.alt * 0.15 && !s.endsWith(' ')) s += ' '
      s += it.str
    })
    if (i > 0) {
      const salto = l.y - linhas[i - 1].y
      texto += salto > l.alt * 1.9 ? '\n\n' : '\n'
    }
    texto += s.trim()
  })
  return texto
}

// ---------------------------------------------------------------
// 2) Imagem/escaneado: OCR em português (carregado só quando usado)
// ---------------------------------------------------------------
let trabalhador = null
export async function textoPorOcr(canvasRecorte, aoProgredir) {
  if (!trabalhador) {
    const { createWorker } = await import('tesseract.js')
    trabalhador = await createWorker('por', 1, {
      logger: (m) => m.status === 'recognizing text' && aoProgredir?.(Math.round(m.progress * 100)),
    })
  }
  const { data } = await trabalhador.recognize(canvasRecorte, {}, { blocks: true, text: true })
  return textoDasLinhasOcr(data)
}

// Usa o espaço vertical entre as linhas lidas para separar parágrafos
export function textoDasLinhasOcr(data) {
  const linhas = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
  if (!linhas.length) return data.text ?? ''
  const alturas = linhas.map((l) => l.bbox.y1 - l.bbox.y0).sort((a, b) => a - b)
  const altura = alturas[Math.floor(alturas.length / 2)]
  let texto = ''
  linhas.forEach((l, i) => {
    if (i > 0) texto += l.bbox.y0 - linhas[i - 1].bbox.y1 > altura * 0.9 ? '\n\n' : '\n'
    texto += l.text.trim()
  })
  return texto
}

// ---------------------------------------------------------------
// 3) Separa o texto nas caixas
// ---------------------------------------------------------------
const LETRAS = ['A', 'B', 'C', 'D', 'E']
const MARCA_PONTUADA = /^\(?\s*([A-Ea-e])\s*[)\].:–—-]\s*(.*)$/   // A)  (A)  A.  a)  A –
const MARCA_SOLTA = /^([A-E])\s+(\S.*)$/                          // "A texto" (padrão ENEM)
const CABECALHO = /^\s*QUEST[ÃA]O\s*(\d+)\b[\s.:–—-]*(.*)$/i

function marca(linha) {
  const m = linha.match(MARCA_PONTUADA) || linha.match(MARCA_SOLTA)
  return m ? { letra: m[1].toUpperCase(), resto: m[2] } : null
}

// Junta as linhas de um parágrafo, desfazendo hifenização de fim de linha
function juntar(linhas) {
  return linhas
    .map((l) => l.trim())
    .filter(Boolean)
    .reduce((acc, l) => (acc.endsWith('-') && /^[a-zà-ú]/.test(l) ? acc.slice(0, -1) + l : acc ? `${acc} ${l}` : l), '')
}

export function montarCaixas(textoBruto) {
  const texto = textoBruto.replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim()
  let linhas = texto.split('\n')
  const avisos = []

  // Número da questão ("QUESTÃO 12")
  let numero = null
  const iCab = linhas.findIndex((l) => l.trim())
  const cab = iCab >= 0 && linhas[iCab].match(CABECALHO)
  if (cab) {
    numero = Number(cab[1])
    linhas[iCab] = cab[2]
  }

  // Procura a sequência A, B, C, D(, E) em linhas próprias — a última que encaixar
  let inicioAlt = -1
  let posicoes = []
  const candidatosA = linhas.map((l, i) => (marca(l.trim())?.letra === 'A' ? i : -1)).filter((i) => i >= 0)
  for (const iA of candidatosA.reverse()) {
    const pos = [iA]
    for (let i = iA + 1; i < linhas.length && pos.length < 5; i++) {
      if (marca(linhas[i].trim())?.letra === LETRAS[pos.length]) pos.push(i)
    }
    if (pos.length >= 4) { inicioAlt = iA; posicoes = pos; break }
  }

  let alternativas = []
  if (inicioAlt >= 0) {
    alternativas = posicoes.map((p, k) => {
      const fim = posicoes[k + 1] ?? linhas.length
      return { letra: LETRAS[k], texto: juntar([marca(linhas[p].trim()).resto, ...linhas.slice(p + 1, fim)]) }
    })
  } else {
    // Alternativas na mesma linha: "A) x  B) y  C) z ..."
    const corrido = linhas.join(' ')
    const m = corrido.match(/(?:^|\s)\(?[Aa]\s*[).]\s/)
    if (m) {
      const partes = corrido.slice(m.index).split(/(?:^|\s)\(?([A-Ea-e])\s*[).]\s+/).filter((s) => s !== '')
      const lidas = []
      for (let i = 0; i + 1 < partes.length; i += 2) {
        const letra = partes[i].toUpperCase()
        if (partes[i].length === 1 && letra === LETRAS[lidas.length]) lidas.push({ letra, texto: partes[i + 1].trim() })
      }
      if (lidas.length >= 4) {
        alternativas = lidas
        linhas = corrido.slice(0, m.index).split('\n')
        inicioAlt = linhas.length
      }
    }
  }
  if (!alternativas.length) avisos.push('Não encontrei as alternativas; confira a caixa de alternativas.')

  // Antes das alternativas: parágrafos. O último é o comando; os anteriores, o texto de apoio.
  const corpo = (inicioAlt >= 0 ? linhas.slice(0, inicioAlt) : linhas).join('\n')
  const paragrafos = corpo.split(/\n\s*\n/).map((p) => juntar(p.split('\n'))).filter(Boolean)

  let enunciado = ''
  let texto_base = ''
  if (paragrafos.length === 1) {
    // Sem divisão clara: tenta separar a última frase (normalmente a pergunta)
    const frases = paragrafos[0].match(/[^.?!:]+[.?!:]+["”)]*\s*|[^.?!:]+$/g) ?? [paragrafos[0]]
    if (frases.length > 1 && paragrafos[0].length > 150) {
      enunciado = frases.pop().trim()
      texto_base = frases.join('').trim()
    } else {
      enunciado = paragrafos[0]
    }
  } else if (paragrafos.length > 1) {
    enunciado = paragrafos.pop()
    texto_base = paragrafos.join('\n\n')
  }
  if (!enunciado) avisos.push('Não identifiquei o comando da questão.')

  return { numero, texto_base, enunciado, alternativas, avisos }
}
