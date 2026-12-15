# PRD — Sistema de Gestão Igreja Vidas Sul

> Status: decisões fechadas em entrevista (12/12/2026). Seams de teste aguardando confirmação.

## 1. Objetivo
Acompanhar visitantes até virarem membros de uma célula, controlar presença nas células e dar ao pastor um painel com financeiro, membros e faltas.

## 2. Perfis e permissões
Papéis **combináveis** por pessoa, ligados/desligados pelo pastor no painel:

| Papel | Pode |
|---|---|
| Pastor | Tudo. Único que concede o papel Pastor. Dashboard completo. |
| Diácono | Cadastrar visitantes; ver visitantes do dia. |
| Líder | Ver só a(s) própria(s) célula(s); presença; visitantes encaminhados; completar cadastro de membro. |
| Financeiro — lançar | Criar/editar lançamentos. |
| Financeiro — ver | Ver relatórios financeiros. |

- Contas só por **convite do pastor** (e-mail + senha).
- Toda mudança de permissão gera registro de auditoria (quem, quando, o quê).

## 3. Fluxos

### 3.1 Visitante
1. Diácono cadastra: nome, telefone, CEP/endereço, checkbox de consentimento (LGPD).
2. Telefone já existente → registra **nova visita** no mesmo cadastro (sem duplicar).
3. ViaCEP completa endereço → Nominatim geocodifica. Falhou → diácono marca no mapa ou vai para fila "sem célula".
4. 24h depois (janela **9h–20h**; fora dela, próximo horário permitido): mensagem de boas-vindas no WhatsApp (texto editável, `{nome}`, `{lider}`), com "Responda SAIR para não receber".
5. No mesmo momento: célula **mais próxima em até 3 km** (Haversine). Líder recebe WhatsApp + item no painel. Sem célula → fila "sem célula" do pastor. Pastor pode reatribuir.
6. Respondeu SAIR → bloqueia mensagens e não encaminha. Para voltar a receber, a própria pessoa responde **VOLTAR** do mesmo número (o encaminhamento cancelado não volta sozinho; o líder retoma o contato se fizer sentido).
7. Líder não atualizou status em **72h** → alerta ao pastor.
8. Status: `novo → contatado → foi_a_celula → proposto_membro → membro` (pastor confirma o último passo).

### 3.2 Membro
- Ao confirmar membro: tarefa "Completar cadastro" para o líder — **data de nascimento** e **cônjuge** (link para pessoa existente ou só nome).
- Campos: nome, telefone, endereço, nascimento, data de entrada, batismo (opcional), célula.
- Aniversário: lista do mês (pastor e líder) + parabéns automático às 9h (texto editável, opt-out).

### 3.3 Células e presença
- Célula: o pastor cria a célula e escolhe o(s) líder(es). **Endereço (CEP e número, normalmente a casa do líder), localização, dia da semana e horário são definidos pelo próprio líder**; o pastor também pode editar. O endereço exato não é público. O sistema não cria encontros novos.
- No dia/horário da célula, o líder marca presença dos membros e pode adicionar visitantes. Visitante que aparece na reunião é cadastrado pelo líder ali mesmo: já fica com presença e passa a ser acompanhado pela célula (status "foi à célula"). Conta como **visita** (entra em "visitantes do mês" e recebe as boas-vindas), mas o líder não recebe o aviso de visitante, porque já conhece a pessoa. Membro de outra célula só ganha a presença e não conta como visitante.
- **2 faltas seguidas** → alerta no painel do líder e do pastor (sem WhatsApp para o membro).

### 3.4 Financeiro (manual)
- Lançamento: tipo (dízimo / oferta / despesa), categoria editável, valor **em centavos (inteiro)**, data, descrição, comprovante opcional. Datas que não existem (ex.: 31/02) são recusadas, nunca empurradas para outro dia.
- Dízimo **não** vinculado a membro (menos exposição de dados).

### 3.5 Dashboard do pastor
Seletor de mês na URL (`?month=YYYY-MM`): entradas/saídas, visitantes do mês e conversão em membros, novos membros e total, faltas, fila "sem célula", alertas 72h, aniversariantes.

### 3.6 Implantação inicial
Importação única de **membros** por planilha (CSV exportado do Excel/Google, separador ; ou ,). Colunas: **Nome, Telefone** (obrigatórias), Célula, Nascimento, Membro desde (dd/mm/aaaa). Fluxo: prévia com erros por linha → confirmação que grava tudo ou nada. As células não são importadas: o pastor as cria e o líder preenche endereço, dia e horário. Telefone já cadastrado (ex.: visitante) é atualizado para membro, sem duplicar. **Membro importado fica sem consentimento registrado** e não recebe mensagens automáticas até o líder registrar o aceite (LGPD).

### 3.7 Líderes por convite (decidido em 13/12/2026)
- O pastor gera um **link de convite** (uso único, validade de 7 dias) e manda **apenas para líderes**.
- Pelo link, o líder cria a própria conta (nome, e-mail, telefone) e a **própria célula** (nome, dia, horário). Depois informa o endereço da célula.
- Célula sem endereço não recebe encaminhamentos até o líder informar onde fica.
- As demais contas (diácono, financeiro) continuam sendo criadas pelo pastor.

### 3.8 Cadastro de membros pelo link do grupo
- Os líderes se cadastram **antes**. Depois a igreja manda no grupo um link para o formulário público de cadastro.
- No formulário: nome, telefone, CEP/número, nascimento, **escolha do líder** (lista com líder, célula, bairro, dia e horário — sem telefone nem endereço do líder) e a caixa de **aceite** (obrigatória).
- Ao enviar, a pessoa vira **membro da célula do líder escolhido**, com o consentimento registrado como "autocadastro". Telefone já existente **sem aceite e sem SAIR** (ex.: membro importado) é completado, sem duplicar. Quem **já deu aceite ou respondeu SAIR não é alterado pelo link** (nome, célula, SAIR), e a resposta é a mesma, para não revelar se o número existe; mudanças nesses casos passam pelo líder ou pastor, e quem saiu volta respondendo VOLTAR no WhatsApp.
- Membro cadastrado pelo líder: caixa de aceite **marcada por padrão**; o sistema guarda **quem** registrou o aceite.
- Proteção da página pública: campo isca + tempo mínimo de envio e limite de 5 cadastros a cada 10 min por IP (feito em 14/12/2026).

### 3.9 Aba "Saídas" do pastor
- Quem responde SAIR aparece na aba com nome, telefone, célula e data, e conta como "nova" até o pastor abrir a aba. Não há mensagem de WhatsApp ao pastor (para não aumentar o volume no número).

### 3.10 Rodapé das mensagens
- Toda mensagem automática ao membro/visitante (boas-vindas, parabéns, avisos) termina com um rodapé editável pelo pastor. Padrão: "Fique tranquilo: só enviamos mensagens importantes da igreja. Se preferir não receber, responda SAIR." A mensagem ao líder não leva rodapé.

### 3.11 Avisos do pastor
- O pastor escreve um aviso, vê quantas pessoas vão receber e confirma.
- Destinatários: membros com aceite e sem SAIR.
- Envio **espaçado** (uma mensagem a cada 20–40 s) pela fila, só entre 9h e 20h; fora disso, retoma às 9h.
- **Máximo de 1 aviso por dia.** Quem responde SAIR durante o envio deixa de receber. Falhas ficam registradas e o envio segue.
- Progresso visível: total, enviados, falharam, pendentes.

## 4. Stack e infraestrutura
- **Next.js (App Router) + TypeScript**, web responsivo (diácono usa no celular).
- **PostgreSQL** (app do painel ICP) + **Prisma**; distância via função SQL Haversine (PostGIS dispensado).
- **Better Auth** (e-mail/senha, convite).
- **pg-boss** (fila no Postgres) num **worker Node separado** — mensagens 24h, parabéns, alertas.
- **Evolution API** (app do ICP) com **chip dedicado**, atrás da interface `WhatsAppSender`.
- **VPS iContainer ICP Core** (4 vCPU, 6 GB, Ubuntu): deploy via Git pelo painel; serviços web, worker, postgres, evolution.
- Domínio: subdomínio provisório do Erick; domínio próprio depois.
- Backup: `pg_dump` diário via cron do ICP + cópia externa (ex.: Backblaze B2), retenção 30 dias.
- Todas as tabelas com `igreja_id` (porta aberta para multi-igreja).

## 5. Modelo de dados (rascunho)
`igrejas`, `usuarios`, `usuario_papeis`, `auditoria_permissoes`, `pessoas` (visitante/membro, status, coordenadas, consentimento, opt_out), `visitas`, `celulas`, `celula_lideres`, `celula_membros`, `encontros`, `presencas`, `encaminhamentos`, `mensagens_modelo`, `lancamentos_financeiros`, `categorias_financeiras`, `tarefas` (completar cadastro), `alertas`.

## 6. LGPD
Dado religioso é sensível. Consentimento explícito no cadastro; opt-out por "SAIR"; mínimo de dados; backups criptografados; acesso por papel.

## 7. Plano de testes (TDD)

Vitest; testes nas **seams** abaixo, ciclo red → green em fatias verticais. Integrações externas (Evolution, ViaCEP, Nominatim, relógio) entram por adaptadores falsos; Postgres real em container de teste.

**Seams propostas (aguardando confirmação):**

| # | Seam (interface pública) | Comportamentos a especificar |
|---|---|---|
| S1 | `celulaMaisProxima(coord, raioKm)` | retorna a mais próxima ≤ 3 km; nenhuma → `null`; empate → menor distância; distância com valores conhecidos (worked example). |
| S2 | `cadastrarVisitante(input, ator)` | cria pessoa+visita; telefone repetido → nova visita; sem consentimento → rejeita; sem coordenada → fila "sem célula". |
| S3 | `proximoHorarioEnvio(agora+24h)` | dentro de 9–20h mantém; antes das 9h → 9h; após 20h → 9h do dia seguinte (fuso America/Sao_Paulo). |
| S4 | Worker `processarBoasVindas(job)` | envia via `WhatsAppSender`; opt-out não envia; cria encaminhamento ao líder; falha → retry. |
| S5 | `receberMensagemWhatsApp(webhook)` | "SAIR" → opt-out e cancela encaminhamento; "VOLTAR" (depois do SAIR) → volta a receber. |
| S6 | `pode(usuario, acao, recurso)` | papéis combináveis; líder só vê a própria célula; só pastor concede Pastor; auditoria registrada. |
| S7 | `registrarPresenca(encontro, presencas)` | 2 faltas seguidas → alerta para líder e pastor; 1 falta não alerta. |
| S8 | `resumoDashboard(mes)` | limites do mês corretos (inclui o mês todo, exclui 1º instante do seguinte); conversão; somas em centavos. |
| S9 | `importarPlanilha(arquivo)` | pré-visualização com erros por linha; nada é gravado até confirmar. |
| S10 | Aniversários / alerta 72h (jobs) | gera parabéns no dia às 9h respeitando opt-out; líder sem atualização em 72h → alerta. |

Ordem de fatias: S1 → S2 → S3 → S4 → S5 → S6 → S7 → S8 → S10 → S9.

## 8. Ordem de entrega
1. Auth + papéis + cadastro de células e visitantes + encaminhamento por distância.
2. Mensagem 24h + opt-out + alerta 72h.
3. Presença nas células + alertas de falta.
4. Financeiro + dashboard.
5. Membro completo, aniversários, importação.
6. **Painel público "Encontre uma célula"** (sem login): o visitante informa o CEP e vê as células próximas com dia e horário. A definir: o que é público (bairro aproximado em vez do endereço exato do líder), se o visitante pode pedir contato por ali (com consentimento) e proteção contra robôs.

## 9. UI/UX
Referência visual: foto da igreja (a enviar). Seguir `emil-design-eng` e `web-design-guidelines`: mobile-first para diácono e líder, áreas de toque ≥ 44px, estados loading/vazio/erro, foco visível, labels.

## 10. Pendências e riscos
- Evolution API (não oficial): risco de banimento do número — mitigar com chip dedicado e volume baixo.
- Disponibilidade do PostGIS no Postgres do ICP não verificada (não é necessário).
- Domínio definitivo a adquirir.
- Precisão do Nominatim em endereços brasileiros — fallback manual no mapa.

### 10.1 A fazer (adiado — anotado em 15/12/2026)
- **Backup automático do banco (prioridade alta antes do uso real).** Hoje não há cópia dos dados.
  Proposta: `pg_dump` diário do banco `vidas_sul` (container `ic-postgresql-F1dD`) para uma pasta
  fora do container na VPS, guardando os últimos 14 dias; idealmente uma cópia também fora da VPS
  (ex.: armazenamento em nuvem). Testar a restauração uma vez.
- **Segurança operacional**: tirar `vidas_sul` de `VPS_SQL_DATABASES` no MCP `vps` depois que a
  conta do pastor de verdade existir; trocar a senha de teste do ERICK ADM (ou remover o acesso).
- **SSL dos outros sites da VPS**: migrar os certificados da conta ZeroSSL (erro 409) para a conta
  Let's Encrypt antes de fevereiro de 2027.
- **Domínio próprio da igreja**: ao registrar, atualizar `BETTER_AUTH_URL` e reconectar o WhatsApp
  (o webhook usa essa URL).
- Relatórios em PDF/Excel (financeiro do mês, presença por célula).
