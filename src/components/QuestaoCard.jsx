import { useEffect, useState } from 'react'
import { linksAssinados, supabase } from '../supabase'

// Mostra uma questão. modo "treino": corrige na hora.
// modo "simulado": só registra a marcação (correção no final).
export default function QuestaoCard({ q, indice, modo = 'treino', marcadaInicial, onMarcar, revelar = false, previa = false }) {
  const [marcada, setMarcada] = useState(marcadaInicial ?? null)
  const [imgs, setImgs] = useState([])
  const corrigir = modo === 'treino' ? marcada !== null : revelar

  useEffect(() => {
    linksAssinados('imagens', q.imagens).then(setImgs).catch(() => setImgs([]))
  }, [q.imagens])

  async function marcar(letra) {
    if (modo === 'treino' && marcada !== null) return
    if (modo === 'simulado' && revelar) return
    setMarcada(letra)
    onMarcar?.(q.id, letra)
    if (modo === 'treino' && !previa) {
      await supabase.from('respostas').insert({
        questao_id: q.id, marcada: letra, correta: letra === q.gabarito,
      })
    }
  }

  const origem = [q.provas?.banca, q.provas?.ano, q.numero && `Q${q.numero}`].filter(Boolean).join(' · ')

  return (
    <article className="cartao questao">
      <div className="meta">
        {indice != null && <strong>{indice}.</strong>}
        <span>{origem}</span>
        {q.area && <span className="etiqueta">{[q.area, q.disciplina, q.assunto].filter(Boolean).join(" › ")}</span>}
      </div>
      {q.texto_base && <div className="texto-base">{q.texto_base}</div>}
      {imgs.map((src) => <img key={src} src={src} alt="" className="figura" />)}
      <p className="enunciado">{q.enunciado}</p>
      <ol className="alternativas">
        {q.alternativas.map(({ letra, texto }) => {
          let cls = ''
          if (marcada === letra) cls = 'marcada'
          if (corrigir && letra === q.gabarito) cls = 'certa'
          else if (corrigir && marcada === letra) cls = 'errada'
          return (
            <li key={letra}>
              <button className={`alt ${cls}`} onClick={() => marcar(letra)}>
                <b>{letra}</b> {texto}
              </button>
            </li>
          )
        })}
      </ol>
      {corrigir && (
        <div className="resolucao">
          <p><strong>Gabarito: {q.gabarito}</strong>{marcada && (marcada === q.gabarito ? ' — você acertou.' : ` — você marcou ${marcada}.`)}</p>
          {q.comentario && <p>{q.comentario}</p>}
        </div>
      )}
    </article>
  )
}
