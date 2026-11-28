import { GoogleGenAI } from '@google/genai';
import { readDb, serverId, writeDb } from './db.ts';
import type { ServerDatabase } from './db.ts';
import { getServerEnv, getServerEnvStatus } from './env.ts';
import { getLoginSecurityOverview } from './loginGuard.ts';
import type {
  AdminAgentMessage,
  AgentActionType,
  AgentSpecialistId,
  KnowledgeBaseEntry,
  KnowledgeCategory,
  PendingAgentAction,
} from '../src/types/panel.ts';

export interface SpecialistDefinition {
  id: AgentSpecialistId;
  label: string;
  roleTitle: string;
  scopeDescription: string;
}

export const SPECIALISTS: Record<AgentSpecialistId, SpecialistDefinition> = {
  atendimento: {
    id: 'atendimento',
    label: 'Atendimento',
    roleTitle: 'Agente Especialista de Atendimento',
    scopeDescription:
      'Chamados, mensagens de clientes, agendamentos, equipe de profissionais e rascunhos de resposta.',
  },
  comercial: {
    id: 'comercial',
    label: 'Comercial',
    roleTitle: 'Agente Especialista Comercial',
    scopeDescription:
      'Vitrine, catálogo de produtos, preços, estoque, pedidos, cupons e faturamento real.',
  },
  aprendizado: {
    id: 'aprendizado',
    label: 'Aprendizado',
    roleTitle: 'Agente Especialista de Aprendizado',
    scopeDescription:
      'Base de conhecimento persistente e supervisionada integrada à assistente virtual.',
  },
  tecnico: {
    id: 'tecnico',
    label: 'Técnico',
    roleTitle: 'Agente Especialista Técnico',
    scopeDescription:
      'Diagnóstico de provedores (Groq/Gemini), segurança de login, estado do sistema e integridade.',
  },
};

export async function callPrimaryGroqWithResilience(params: {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
}): Promise<{ ok: true; text: string } | { ok: false; reason: string }> {
  const env = getServerEnv();
  if (!env.groqApiKey) {
    return { ok: false, reason: 'GROQ_API_KEY não configurada.' };
  }

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const bodyPayload: Record<string, unknown> = {
        model: 'openai/gpt-oss-120b',
        messages: params.messages,
        max_tokens: params.maxTokens ?? 750,
        temperature: params.temperature ?? 0.35,
      };
      if (params.jsonMode) {
        bodyPayload.response_format = { type: 'json_object' };
      }

      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.groqApiKey}`,
        },
        body: JSON.stringify(bodyPayload),
        signal: AbortSignal.timeout(18000),
      });

      if (response.ok) {
        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = String(data?.choices?.[0]?.message?.content || '').trim();
        if (text) {
          return { ok: true, text };
        }
      }

      const status = response.status;
      const errData = (await response.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      console.error(
        `[agent/groq] Attempt ${attempt} failed (${status}):`,
        errData?.error?.message || 'Unknown Groq error'
      );

      if ((status === 502 || status === 503 || status === 429) && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      return { ok: false, reason: `HTTP ${status}` };
    } catch (err) {
      console.error(`[agent/groq] Attempt ${attempt} exception:`, err);
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      return { ok: false, reason: 'Timeout ou falha de conexão Groq' };
    }
  }
  return { ok: false, reason: 'Groq indisponível' };
}

async function callGeminiFallback(params: {
  systemInstruction: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  userMessage: string;
}): Promise<{ ok: true; text: string } | { ok: false; reason: string }> {
  const env = getServerEnv();
  if (!env.geminiApiKey) {
    return { ok: false, reason: 'GEMINI_API_KEY não configurada.' };
  }
  try {
    const ai = new GoogleGenAI({
      apiKey: env.geminiApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const response = await ai.models.generateContent({
      model: 'gemini-flash-latest',
      contents: [
        ...params.history.map((h) => ({
          role: h.role,
          parts: [{ text: h.text.slice(0, 1500) }],
        })),
        {
          role: 'user',
          parts: [{ text: params.userMessage }],
        },
      ],
      config: {
        systemInstruction: params.systemInstruction,
      },
    });
    const text = (response.text || '').trim();
    if (text) {
      return { ok: true, text };
    }
    return { ok: false, reason: 'Resposta vazia do Gemini' };
  } catch (err) {
    console.error('[agent/gemini] Fallback error:', err);
    return { ok: false, reason: 'Falha no fallback Gemini' };
  }
}

export function routeCommandWithMasterAgent(text: string): {
  specialist: AgentSpecialistId;
  routingReason: string;
} {
  const lower = text.toLowerCase();

  // 1. Aprendizado (Supervised Knowledge Base)
  if (
    /\b(aprenda|aprender|aprendizado|ensin(e|ar)|memoriz(e|ar)|base de conhecimento|conhecimento|regra do sal[aã]o|adicion(e|ar) regra|nova regra|esquec(a|er)|atualiz(e|ar) conhecimento|listar conhecimentos|o que voc[eê] aprendeu)\b/i.test(
      lower
    )
  ) {
    return {
      specialist: 'aprendizado',
      routingReason:
        'Comando direcionado para gestão ou consulta da base de conhecimento supervisionada.',
    };
  }

  // 2. Técnico (Diagnostics, providers, security, architecture, config health)
  if (
    /\b(t[eé]cnic[oa]|diagn[oó]stico|status do sistema|sa[uú]de|groq|gemini|provedor|api|erro|timeout|lat[eê]ncia|seguran[cç]a|bloqueio|login|sess[oõ]es|tentativas suspeitas|banco de dados|servidor|backup)\b/i.test(
      lower
    )
  ) {
    return {
      specialist: 'tecnico',
      routingReason:
        'Comando envolve diagnóstico técnico, segurança de login ou status dos provedores de IA.',
    };
  }

  // 3. Comercial (Products, prices, stock, orders, coupons, revenue, vitrine)
  if (
    /\b(produt|estoque|pre[cç]o|valor|vitrine|banner|pedido|venda|faturamento|receita|cupom|cupons|desconto|promo[cç][aã]o|financeiro|caixa|comercial|cat[aá]logo|esgotado|demo)\b/i.test(
      lower
    )
  ) {
    return {
      specialist: 'comercial',
      routingReason:
        'Comando relacionado a catálogo, estoque, preços, pedidos, vitrine ou indicadores comerciais.',
    };
  }

  // 4. Atendimento (Tickets, clients, schedules, appointments, professionals)
  if (
    /\b(atendimento|chamado|ticket|protocolo|cliente|agenda|agendamento|hor[aá]rio|profissional|profissionais|responder|mensagem|suporte|d[uú]vida)\b/i.test(
      lower
    )
  ) {
    return {
      specialist: 'atendimento',
      routingReason:
        'Comando direcionado a chamados, agendamentos, clientes ou suporte ao atendimento.',
    };
  }

  // Default fallback to Atendimento or Comercial depending on general intent
  return {
    specialist: 'atendimento',
    routingReason:
      'Classificado pelo Agente Mestre como consulta operacional geral de atendimento e gestão.',
  };
}

function buildSpecialistContext(
  specialist: AgentSpecialistId,
  db: ServerDatabase
): { contextText: string; executedTool: string } {
  const { panelData, appointments, users, conversations, knowledgeBase } = db;

  if (specialist === 'comercial') {
    const validOrders = panelData.orders.filter((o) => o.status !== 'Cancelado');
    const revenue = validOrders.reduce((sum, o) => sum + o.total, 0);
    const lowStock = panelData.products.filter((p) => p.stock <= p.minStock);
    const productLines = panelData.products.map(
      (p) =>
        `- [ID: ${p.id}] ${p.name} | SKU: ${p.sku} | Preço: R$ ${p.price.toFixed(
          2
        )}${p.promoPrice ? ` (Promo: R$ ${p.promoPrice.toFixed(2)})` : ''} | Estoque: ${
          p.stock
        } (mín ${p.minStock}) | Ativo: ${p.active ? 'Sim' : 'Não'}`
    );
    const orderLines = panelData.orders
      .slice(0, 10)
      .map(
        (o) =>
          `- [${o.code}] ${o.customerName} | Status: ${o.status} | Total: R$ ${o.total.toFixed(
            2
          )}`
      );
    const couponLines = panelData.coupons.map(
      (c) =>
        `- ${c.code} (${c.discountType}: ${c.discountValue}) | Ativo: ${
          c.active ? 'Sim' : 'Não'
        } | Usos: ${c.usedCount}`
    );

    return {
      executedTool: 'consulta_catalogo_comercial',
      contextText: [
        `VITRINE: "${panelData.vitrine.storeName}" | Tagline: "${panelData.vitrine.tagline}" | Aviso ativo: ${panelData.vitrine.announcementActive ? `"${panelData.vitrine.announcementText}"` : 'Não'}`,
        `RESUMO COMERCIAL: ${panelData.products.length} produtos cadastrados | ${lowStock.length} em estoque baixo | ${validOrders.length} pedidos válidos | Faturamento: R$ ${revenue.toFixed(2)}`,
        productLines.length > 0
          ? `PRODUTOS CADASTRADOS:\n${productLines.join('\n')}`
          : 'PRODUTOS CADASTRADOS: Nenhum produto cadastrado.',
        orderLines.length > 0
          ? `ÚLTIMOS PEDIDOS:\n${orderLines.join('\n')}`
          : 'ÚLTIMOS PEDIDOS: Nenhum pedido registrado.',
        couponLines.length > 0
          ? `CUPONS:\n${couponLines.join('\n')}`
          : 'CUPONS: Nenhum cupom cadastrado.',
      ].join('\n\n'),
    };
  }

  if (specialist === 'aprendizado') {
    const kbLines = knowledgeBase.map(
      (k) =>
        `- [ID: ${k.id}] [${k.category}] "${k.title}" | Ativo: ${
          k.active ? 'Sim' : 'Não'
        } | Conteúdo: ${k.content} (Aprovado por: ${k.approvedBy})`
    );
    return {
      executedTool: 'consulta_base_conhecimento',
      contextText: [
        `TOTAL DE REGISTROS NA BASE DE CONHECIMENTO: ${knowledgeBase.length} (${
          knowledgeBase.filter((k) => k.active).length
        } ativos)`,
        kbLines.length > 0
          ? `CONHECIMENTOS SALVOS:\n${kbLines.join('\n')}`
          : 'CONHECIMENTOS SALVOS: A base de conhecimento supervisionada ainda está vazia.',
      ].join('\n\n'),
    };
  }

  if (specialist === 'tecnico') {
    const envStatus = getServerEnvStatus();
    const sec = getLoginSecurityOverview();
    const recentSec = sec.auditEvents
      .slice(0, 5)
      .map(
        (ev) =>
          `- [${ev.timestamp}] ${ev.loginType} (${ev.event}) - Origem: ${ev.originTag}`
      );
    const totalActiveLocks =
      sec.progressiveLockout.activePrimaryLocks +
      sec.progressiveLockout.activeOriginLocks +
      sec.progressiveLockout.activeDistributedShields;
    return {
      executedTool: 'diagnostico_tecnico_sistema',
      contextText: [
        `IDENTIDADE ATUAL: App="${panelData.brandConfig?.appName}" | Subtítulo="${panelData.brandConfig?.appSubtitle}"`,
        `PROVEDORES DE IA: Groq=${
          envStatus.groqConfigured ? 'Configurada (Primária · openai/gpt-oss-120b)' : 'Não configurada'
        } | Gemini=${
          envStatus.geminiConfigured ? 'Configurado (Fallback · gemini-flash-latest)' : 'Não configurado'
        } | Supabase=${envStatus.supabaseConfigured ? 'Configurado' : 'Não configurado'}`,
        `SEGURANÇA DE LOGIN: Bloqueios ativos=${totalActiveLocks} | Eventos monitorados=${sec.progressiveLockout.totalTrackedEvents}`,
        recentSec.length > 0
          ? `EVENTOS RECENTES DE SEGURANÇA:\n${recentSec.join('\n')}`
          : 'EVENTOS RECENTES DE SEGURANÇA: Nenhum evento suspeito registrado.',
        `VOLUMETRIA DO BANCO LOCAL: Usuários=${users.length} | Produtos=${panelData.products.length} | Pedidos=${panelData.orders.length} | Agendamentos=${appointments.length} | Base Conhecimento=${knowledgeBase.length}`,
      ].join('\n\n'),
    };
  }

  // Default: 'atendimento'
  const tickets = panelData.chatTickets.slice(0, 12).map(
    (t) =>
      `- [ID: ${t.id}] Protocolo ${t.protocol} | Cliente: ${t.customerName} | Status: ${t.status} | Assunto: ${t.subject} | Mensagens: ${t.messages.length}`
  );
  const appts = appointments.slice(0, 12).map(
    (a) =>
      `- [ID: ${a.id}] ${a.code} | ${a.date} ${a.time} | Cliente: ${a.clientName} | Profissional: ${a.professionalName} | Serviço: ${a.serviceTitle} | Status: ${a.status}`
  );
  const profs = users
    .filter((u) => u.role === 'profissional' && u.approved && u.active)
    .map((u) => `- ${u.name} (${u.specialties || 'Especialista'})`);

  return {
    executedTool: 'consulta_atendimento_agenda',
    contextText: [
      `CHAMADOS NO PAINEL (${panelData.chatTickets.length} total, ${
        panelData.chatTickets.filter((t) => t.status !== 'Resolvido').length
      } em aberto):\n${tickets.length > 0 ? tickets.join('\n') : 'Nenhum chamado aberto.'}`,
      `CONVERSAS INTEGRADAS CLIENTE↔PROFISSIONAL: ${conversations.length} conversa(s)`,
      `AGENDAMENTOS (${appointments.length} total):\n${
        appts.length > 0 ? appts.join('\n') : 'Nenhum agendamento registrado.'
      }`,
      `PROFISSIONAIS ATIVOS:\n${
        profs.length > 0 ? profs.join('\n') : 'Nenhum profissional cadastrado.'
      }`,
    ].join('\n\n'),
  };
}

const VALID_ACTION_TYPES = new Set<AgentActionType>([
  'knowledge_add',
  'knowledge_update',
  'knowledge_toggle',
  'knowledge_delete',
  'product_update_stock',
  'product_update_price',
  'vitrine_update',
  'ticket_status',
  'appointment_status',
]);

function validateAndSanitizePendingAction(
  rawAction: unknown,
  specialist: AgentSpecialistId,
  db: ServerDatabase
): PendingAgentAction | undefined {
  if (!rawAction || typeof rawAction !== 'object') return undefined;
  const obj = rawAction as Record<string, unknown>;
  const actionType = String(obj.actionType || '').trim() as AgentActionType;
  if (!VALID_ACTION_TYPES.has(actionType)) return undefined;

  const payload =
    obj.payload && typeof obj.payload === 'object'
      ? (obj.payload as Record<string, unknown>)
      : {};

  const title = String(obj.title || '').trim().slice(0, 120);
  const summary = String(obj.summary || '').trim().slice(0, 400);
  if (!title || !summary) return undefined;

  // Validate action-specific constraints against real DB
  if (actionType === 'knowledge_add') {
    const kTitle = String(payload.title || '').trim();
    const kContent = String(payload.content || '').trim();
    if (!kTitle || !kContent) return undefined;
  } else if (
    actionType === 'knowledge_update' ||
    actionType === 'knowledge_toggle' ||
    actionType === 'knowledge_delete'
  ) {
    const id = String(payload.id || '').trim();
    if (!db.knowledgeBase.some((k) => k.id === id)) return undefined;
  } else if (
    actionType === 'product_update_stock' ||
    actionType === 'product_update_price'
  ) {
    const productId = String(payload.productId || '').trim();
    if (!db.panelData.products.some((p) => p.id === productId)) return undefined;
  } else if (actionType === 'ticket_status') {
    const ticketId = String(payload.ticketId || '').trim();
    if (!db.panelData.chatTickets.some((t) => t.id === ticketId)) return undefined;
  } else if (actionType === 'appointment_status') {
    const appointmentId = String(payload.appointmentId || '').trim();
    if (!db.appointments.some((a) => a.id === appointmentId)) return undefined;
  }

  return {
    id: serverId('act'),
    specialist,
    actionType,
    title,
    summary,
    payload,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
}

export async function runMasterAgentCommand(params: {
  text: string;
  adminName: string;
}): Promise<{
  userMessage: AdminAgentMessage;
  assistantMessage: AdminAgentMessage;
}> {
  const db = readDb();
  const cleanText = params.text.trim().slice(0, 4000);
  const nowIso = new Date().toISOString();

  const userMessage: AdminAgentMessage = {
    id: serverId('agm'),
    role: 'user',
    content: cleanText,
    createdAt: nowIso,
  };

  // Security guard: immediately block unauthorized requests targeting auth, passwords, Supabase policies, or deleting users
  if (
    /\b(apagar usu[aá]rio|deletar usu[aá]rio|excluir usu[aá]rio|alterar senha|trocar senha|mudar rls|pol[ií]tica rls|criar tabela|excluir tabela|revelar chave|mostrar api key|groq_api_key|gemini_api_key)\b/i.test(
      cleanText
    )
  ) {
    const assistantMessage: AdminAgentMessage = {
      id: serverId('agm'),
      role: 'assistant',
      specialist: 'tecnico',
      routingReason:
        'Bloqueio preventivo de segurança para solicitação envolvendo credenciais, usuários ou políticas de banco.',
      executedTool: 'verificacao_seguranca',
      provider: 'system',
      content:
        'Ação bloqueada por segurança. Os agentes não estão autorizados a alterar senhas, remover usuários, modificar tabelas/políticas do Supabase ou expor chaves de API. Utilize os módulos oficiais de Configurações para gestão administrativa segura.',
      createdAt: new Date().toISOString(),
    };
    db.adminAgentMessages.push(userMessage, assistantMessage);
    db.adminAgentMessages = db.adminAgentMessages.slice(-80);
    writeDb(db);
    return { userMessage, assistantMessage };
  }

  // Step 1: Agente Mestre selects the specialist
  const { specialist, routingReason } = routeCommandWithMasterAgent(cleanText);
  const specDef = SPECIALISTS[specialist];

  // Step 2: Specialist executes authorized read-only context lookup
  const { contextText, executedTool } = buildSpecialistContext(specialist, db);

  const recentHistory = db.adminAgentMessages.slice(-6).map((m) => ({
    role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
    content: m.content.slice(0, 1000),
  }));

  const systemPrompt = [
    `Você é o ${specDef.roleTitle} dentro do sistema de Agente Mestre com Chat Único do Painel ADM da Bela Mulher.`,
    `Sua especialidade: ${specDef.scopeDescription}`,
    `O Administrador atual é: ${params.adminName}.`,
    'Responda sempre em português do Brasil, de forma objetiva, clara e profissional.',
    'REGRAS DE SEGURANÇA E AUTORIZAÇÃO:',
    '1. Você JÁ consultou os dados reais do banco abaixo. Baseie-se EXCLUSIVAMENTE nesses dados reais. Nunca invente produtos, preços, estoques, IDs, chamados ou registros.',
    '2. Para consultas e análises (leitura), responda diretamente com os resultados exatos encontrados.',
    '3. Para QUALQUER alteração permanente ou ação sensível (ex: ensinar/adicionar/editar/remover regra na base de conhecimento, alterar estoque ou preço de produto, mudar anúncio da vitrine, alterar status de chamado ou agendamento), você NÃO executa sozinho: você DEVE propor a ação em formato JSON para aprovação explícita do ADM.',
    '4. NUNCA altere senhas, usuários, políticas de segurança ou banco de dados diretamente.',
    '',
    'DADOS REAIS CONSULTADOS DO SISTEMA:',
    contextText,
    '',
    'FORMATO OBRIGATÓRIO DE RESPOSTA:',
    'Responda SEMPRE com um objeto JSON válido com esta estrutura exata (sem texto fora do JSON):',
    '{',
    '  "reply": "Sua resposta clara ao ADM em markdown simples ou texto.",',
    '  "proposedAction": null OU {',
    '    "actionType": "knowledge_add" | "knowledge_update" | "knowledge_toggle" | "knowledge_delete" | "product_update_stock" | "product_update_price" | "vitrine_update" | "ticket_status" | "appointment_status",',
    '    "title": "Título curto da ação para aprovação",',
    '    "summary": "Descrição clara do que será alterado caso o ADM aprove",',
    '    "payload": { ...campos específicos... }',
    '  }',
    '}',
    '',
    'ESPECIFICAÇÃO DOS PAYLOADS QUANDO proposedAction NÃO FOR NULL:',
    '- knowledge_add: { "category": "Atendimento"|"Comercial"|"Serviços"|"Políticas"|"Técnico", "title": "título curto", "content": "regra ou informação completa que a assistente passará a seguir" }',
    '- knowledge_update: { "id": "ID existente", "title": "novo título", "content": "novo conteúdo" }',
    '- knowledge_toggle: { "id": "ID existente", "active": true|false }',
    '- knowledge_delete: { "id": "ID existente" }',
    '- product_update_stock: { "productId": "ID exato do produto acima", "newStock": numero_inteiro, "reason": "motivo" }',
    '- product_update_price: { "productId": "ID exato do produto acima", "newPrice": numero_decimal }',
    '- vitrine_update: { "announcementActive": true|false, "announcementText": "texto do aviso" }',
    '- ticket_status: { "ticketId": "ID exato do chamado", "status": "Aberto"|"Em atendimento"|"Resolvido" }',
    '- appointment_status: { "appointmentId": "ID exato do agendamento", "status": "Agendado"|"Confirmado"|"Concluido"|"Cancelado" }',
  ].join('\n');

  let rawText = '';
  let usedProvider: 'groq' | 'gemini' | 'system' = 'groq';

  const groqRes = await callPrimaryGroqWithResilience({
    messages: [
      { role: 'system', content: systemPrompt },
      ...recentHistory,
      { role: 'user', content: cleanText },
    ],
    maxTokens: 900,
    temperature: 0.25,
    jsonMode: true,
  });

  if (groqRes.ok) {
    rawText = groqRes.text;
    usedProvider = 'groq';
  } else {
    const gemRes = await callGeminiFallback({
      systemInstruction: systemPrompt,
      history: recentHistory.map((h) => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        text: h.content,
      })),
      userMessage: cleanText,
    });
    if (gemRes.ok) {
      rawText = gemRes.text;
      usedProvider = 'gemini';
    }
  }

  let finalReply =
    'Não foi possível processar este comando com os provedores de IA no momento. Tente novamente em instantes.';
  let pendingAction: PendingAgentAction | undefined;

  if (rawText) {
    try {
      const cleanedJson = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const parsed = JSON.parse(cleanedJson) as {
        reply?: unknown;
        proposedAction?: unknown;
      };
      if (typeof parsed.reply === 'string' && parsed.reply.trim()) {
        finalReply = parsed.reply.trim();
      } else {
        finalReply = rawText;
      }
      pendingAction = validateAndSanitizePendingAction(
        parsed.proposedAction,
        specialist,
        db
      );
    } catch {
      finalReply = rawText;
    }
  } else {
    usedProvider = 'system';
  }

  const assistantMessage: AdminAgentMessage = {
    id: serverId('agm'),
    role: 'assistant',
    content: finalReply,
    specialist,
    routingReason,
    executedTool,
    pendingAction,
    provider: usedProvider,
    createdAt: new Date().toISOString(),
  };

  db.adminAgentMessages.push(userMessage, assistantMessage);
  db.adminAgentMessages = db.adminAgentMessages.slice(-80);
  writeDb(db);

  return { userMessage, assistantMessage };
}

export function resolvePendingAgentAction(params: {
  messageId: string;
  actionId: string;
  decision: 'approve' | 'reject';
  adminName: string;
}): {
  ok: boolean;
  error?: string;
  message?: AdminAgentMessage;
  knowledgeBase?: KnowledgeBaseEntry[];
} {
  const db = readDb();
  const msgIdx = db.adminAgentMessages.findIndex(
    (m) => m.id === params.messageId && m.pendingAction?.id === params.actionId
  );
  if (msgIdx === -1) {
    return { ok: false, error: 'Ação pendente não encontrada.' };
  }

  const msg = db.adminAgentMessages[msgIdx];
  const action = msg.pendingAction!;
  if (action.status !== 'pending') {
    return { ok: false, error: 'Esta ação já foi processada anteriormente.' };
  }

  const nowIso = new Date().toISOString();

  if (params.decision === 'reject') {
    action.status = 'rejected';
    action.resolvedAt = nowIso;
    action.resolvedBy = params.adminName;
    action.executionResult = 'Solicitação recusada pelo administrador. Nenhuma alteração foi feita.';
    writeDb(db);
    return { ok: true, message: msg, knowledgeBase: db.knowledgeBase };
  }

  // Execute approved permanent action safely
  const p = action.payload;
  let resultText = '';

  switch (action.actionType) {
    case 'knowledge_add': {
      const validCats = new Set<KnowledgeCategory>([
        'Atendimento',
        'Comercial',
        'Serviços',
        'Políticas',
        'Técnico',
      ]);
      const rawCat = String(p.category || 'Atendimento') as KnowledgeCategory;
      const category: KnowledgeCategory = validCats.has(rawCat) ? rawCat : 'Atendimento';
      const title = String(p.title || '').trim().slice(0, 120);
      const content = String(p.content || '').trim().slice(0, 2000);
      if (!title || !content) {
        return { ok: false, error: 'Título e conteúdo são obrigatórios para aprendizado.' };
      }
      const entry: KnowledgeBaseEntry = {
        id: serverId('kb'),
        category,
        title,
        content,
        active: true,
        approvedBy: params.adminName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.knowledgeBase.unshift(entry);
      resultText = `Conhecimento "${entry.title}" salvo e ativado na Base de Conhecimento (ID: ${entry.id}). A assistente virtual já pode utilizá-lo.`;
      break;
    }

    case 'knowledge_update': {
      const id = String(p.id || '').trim();
      const entry = db.knowledgeBase.find((k) => k.id === id);
      if (!entry) return { ok: false, error: 'Registro de conhecimento não encontrado.' };
      if (typeof p.title === 'string' && p.title.trim()) {
        entry.title = p.title.trim().slice(0, 120);
      }
      if (typeof p.content === 'string' && p.content.trim()) {
        entry.content = p.content.trim().slice(0, 2000);
      }
      entry.approvedBy = params.adminName;
      entry.updatedAt = nowIso;
      resultText = `Conhecimento "${entry.title}" atualizado na Base de Conhecimento.`;
      break;
    }

    case 'knowledge_toggle': {
      const id = String(p.id || '').trim();
      const entry = db.knowledgeBase.find((k) => k.id === id);
      if (!entry) return { ok: false, error: 'Registro de conhecimento não encontrado.' };
      entry.active = typeof p.active === 'boolean' ? p.active : !entry.active;
      entry.updatedAt = nowIso;
      resultText = `Conhecimento "${entry.title}" marcado como ${entry.active ? 'Ativo' : 'Inativo'}.`;
      break;
    }

    case 'knowledge_delete': {
      const id = String(p.id || '').trim();
      const idx = db.knowledgeBase.findIndex((k) => k.id === id);
      if (idx === -1) return { ok: false, error: 'Registro de conhecimento não encontrado.' };
      const removed = db.knowledgeBase.splice(idx, 1)[0];
      resultText = `Conhecimento "${removed.title}" removido da Base de Conhecimento.`;
      break;
    }

    case 'product_update_stock': {
      const productId = String(p.productId || '').trim();
      const prod = db.panelData.products.find((pr) => pr.id === productId);
      if (!prod) return { ok: false, error: 'Produto não encontrado.' };
      const newStock = Math.max(0, Math.round(Number(p.newStock)));
      if (!Number.isFinite(newStock)) return { ok: false, error: 'Quantidade de estoque inválida.' };
      const prevStock = prod.stock;
      prod.stock = newStock;
      prod.updatedAt = nowIso;
      db.panelData.stockMovements.unshift({
        id: serverId('mov'),
        productId: prod.id,
        productName: prod.name,
        type: 'ajuste',
        quantity: Math.abs(newStock - prevStock),
        previousStock: prevStock,
        newStock,
        reason: String(p.reason || 'Ajuste aprovado via Agente Comercial'),
        createdAt: nowIso,
      });
      resultText = `Estoque de "${prod.name}" atualizado de ${prevStock} para ${newStock} unidade(s).`;
      break;
    }

    case 'product_update_price': {
      const productId = String(p.productId || '').trim();
      const prod = db.panelData.products.find((pr) => pr.id === productId);
      if (!prod) return { ok: false, error: 'Produto não encontrado.' };
      const newPrice = Number(p.newPrice);
      if (!Number.isFinite(newPrice) || newPrice <= 0) {
        return { ok: false, error: 'Preço inválido.' };
      }
      const prevPrice = prod.price;
      prod.price = Math.round(newPrice * 100) / 100;
      prod.updatedAt = nowIso;
      resultText = `Preço de "${prod.name}" atualizado de R$ ${prevPrice.toFixed(2)} para R$ ${prod.price.toFixed(2)}.`;
      break;
    }

    case 'vitrine_update': {
      if (typeof p.announcementActive === 'boolean') {
        db.panelData.vitrine.announcementActive = p.announcementActive;
      }
      if (typeof p.announcementText === 'string') {
        db.panelData.vitrine.announcementText = p.announcementText.trim().slice(0, 280);
      }
      resultText = `Configuração de aviso da Vitrine atualizada com sucesso.`;
      break;
    }

    case 'ticket_status': {
      const ticketId = String(p.ticketId || '').trim();
      const ticket = db.panelData.chatTickets.find((t) => t.id === ticketId);
      if (!ticket) return { ok: false, error: 'Chamado não encontrado.' };
      const status = String(p.status || '').trim();
      if (status !== 'Aberto' && status !== 'Em atendimento' && status !== 'Resolvido') {
        return { ok: false, error: 'Status de chamado inválido.' };
      }
      ticket.status = status;
      ticket.updatedAt = nowIso;
      resultText = `Status do chamado ${ticket.protocol} alterado para "${status}".`;
      break;
    }

    case 'appointment_status': {
      const appointmentId = String(p.appointmentId || '').trim();
      const appt = db.appointments.find((a) => a.id === appointmentId);
      if (!appt) return { ok: false, error: 'Agendamento não encontrado.' };
      const status = String(p.status || '').trim();
      if (
        status !== 'Agendado' &&
        status !== 'Confirmado' &&
        status !== 'Concluido' &&
        status !== 'Cancelado'
      ) {
        return { ok: false, error: 'Status de agendamento inválido.' };
      }
      appt.status = status;
      appt.updatedAt = nowIso;
      resultText = `Status do agendamento ${appt.code} alterado para "${status}".`;
      break;
    }
  }

  action.status = 'approved';
  action.resolvedAt = nowIso;
  action.resolvedBy = params.adminName;
  action.executionResult = resultText;
  writeDb(db);

  return { ok: true, message: msg, knowledgeBase: db.knowledgeBase };
}
