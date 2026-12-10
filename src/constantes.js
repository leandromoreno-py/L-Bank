export const AREAS = ['Linguagens', 'Humanas', 'Natureza', 'Matemática']

export const DISCIPLINAS = {
  Linguagens: ['Português', 'Literatura', 'Inglês', 'Espanhol', 'Artes', 'Educação Física'],
  Humanas: ['História', 'Geografia', 'Filosofia', 'Sociologia'],
  Natureza: ['Biologia', 'Química', 'Física'],
  Matemática: ['Matemática'],
}

export const BANCAS = ['ENEM', 'FUVEST', 'UNICAMP', 'UNESP', 'UERJ', 'UFMA', 'UEMA', 'Outra']

export const LETRAS = ['A', 'B', 'C', 'D', 'E']

export const alternativasVazias = () => LETRAS.map((letra) => ({ letra, texto: '' }))
