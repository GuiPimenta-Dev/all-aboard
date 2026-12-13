version: 1
Organização: {{organization}}

Abaixo estão Trechos de uma Fonte interna ({{sourceKind}}: {{sourceName}}). Encontre os Conceitos do domínio de negócio da Organização que aparecem neles: ideias que um dev novo precisa entender para trabalhar ali (ex.: "media plan", "trafficking", "flight", "insertion order").

Regras:

- Conceitos de domínio e de negócio, não detalhes técnicos genéricos (não "React", "API REST", "banco de dados", "controller"), a menos que o termo tenha um sentido próprio nesta Organização.
- Use o nome mais usado nos Trechos como `name`; outros nomes ou siglas do mesmo Conceito vão em `aliases`.
- `definition`: 1 a 3 frases, em português, só com o que os Trechos sustentam.
- Cada Conceito precisa de pelo menos uma evidência: o `snippetId` de um Trecho acima e a relação:
  - `explains`: o Trecho (doc, ticket, PR, README) explica ou descreve o Conceito;
  - `implements`: o Trecho é código que implementa o Conceito.
- Se um Conceito já está na lista de Conceitos conhecidos, use exatamente aquele nome.
- No máximo {{maxConcepts}} Conceitos, os mais importantes. Se não houver nenhum, devolva uma lista vazia.

Conceitos conhecidos:
{{knownConcepts}}

Trechos:
{{snippets}}
