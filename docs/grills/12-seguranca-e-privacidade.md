# Grill 12: Segurança e privacidade

Status: fechado.

## Decisões

78. Login com GitHub, GitLab ou Azure DevOps (ampliado na Q86) (o mesmo provedor onde está o código). Quem não tem conta lá não entra na versão 1. Bônus: o Time do dev pode vir direto dos times do provedor.
79. Chaves e senhas só em variáveis de ambiente no docker-compose; trocar uma chave exige reiniciar a Instalação.
80. A ingestão nunca guarda segredos (arquivos .env e chaves detectadas viram [removido]); o setup mostra ao Admin o que vai para cada provedor (LLM, ElevenLabs) e ele aceita.
81. Admins = lista de usuários do GitHub/GitLab numa variável de ambiente; todo o resto entra como dev.
82. Nomes de empresas clientes podem aparecer; dados pessoais (e-mails, telefones, nomes de pessoas) não. Um Revisor de sensibilidade barra o Roteiro que tiver (soma-se aos Revisores do ADR 0011).
83. Trechos removidos das Fontes são apagados do banco; os Capítulos que os citavam ficam desatualizados e são refeitos. O Admin pode tirar um Capítulo do ar na hora.

## Questões levadas para o Grill 13

- Confirmar se a Monks usa GitHub ou GitLab (define o login e os Times).
- Estimar o custo por Capítulo para o orçamento mensal (Q52).
