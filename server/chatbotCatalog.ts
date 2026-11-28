import type { Product } from '../src/types/panel.ts';

export type BagActionItem =
  | {
      type: 'add';
      product: Product;
      quantity: number;
    }
  | {
      type: 'remove';
      product: Product;
      quantity?: number;
    }
  | {
      type: 'clear';
    }
  | {
      type: 'open_bag';
      target?: 'chat' | 'vitrine';
    };

export interface BagResolutionResult {
  intent: 'none' | 'add' | 'remove' | 'clear' | 'open_bag';
  hasAddIntent: boolean;
  hasBagIntent: boolean;
  actions: BagActionItem[];
  unresolvedSegments: string[];
  stockWarnings: string[];
}

interface ChatHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

interface BagSnapshotEntry {
  productId: string;
  quantity: number;
}

const NUMBER_WORDS: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
};

const NOISE_WORDS = new Set([
  'o',
  'a',
  'os',
  'as',
  'um',
  'uma',
  'uns',
  'umas',
  'de',
  'da',
  'do',
  'das',
  'dos',
  'em',
  'na',
  'no',
  'nas',
  'nos',
  'para',
  'pra',
  'pro',
  'com',
  'por',
  'favor',
  'pfv',
  'e',
  'ou',
  'me',
  'minha',
  'meu',
  'meus',
  'minhas',
  'sua',
  'seu',
  'esse',
  'essa',
  'este',
  'esta',
  'desse',
  'dessa',
  'deste',
  'desta',
  'dele',
  'dela',
  'isso',
  'aqui',
  'ai',
  'la',
  'demo',
  'produto',
  'produtos',
  'item',
  'itens',
  'unidade',
  'unidades',
  'un',
  'sacola',
  'carrinho',
  'cesta',
  'pedido',
  'adiciona',
  'adicione',
  'adicionar',
  'adicionem',
  'coloca',
  'coloque',
  'colocar',
  'inclui',
  'inclua',
  'incluir',
  'acrescenta',
  'acrescente',
  'acrescentar',
  'bota',
  'bote',
  'botar',
  'poe',
  'ponha',
  'quero',
  'queria',
  'gostaria',
  'comprar',
  'levar',
  'pegar',
  'pega',
  'manda',
  'mandar',
  'separa',
  'separar',
  'remova',
  'remove',
  'remover',
  'tira',
  'tire',
  'tirar',
  'retira',
  'retire',
  'retirar',
  'exclui',
  'exclua',
  'excluir',
  'apaga',
  'apague',
  'apagar',
  'diminui',
  'diminua',
  'diminuir',
  'reduz',
  'reduza',
  'reduzir',
  'esvazia',
  'esvazie',
  'esvaziar',
  'limpa',
  'limpe',
  'limpar',
  'tudo',
  'todos',
  'todas',
  'mais',
  'menos',
  'outro',
  'outra',
  'mesmo',
  'mesma',
  'ja',
  'agora',
  'pode',
  'consegue',
  'voce',
  'voces',
  'ola',
  'oi',
  'bela',
  'mulher',
]);

export function normalizeMatchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function matchCatalogProductsForReply(
  replyText: string,
  activeProducts: Product[]
): Product[] {
  const normalizedReply = normalizeMatchText(replyText);
  if (!normalizedReply) return [];
  const paddedReply = ` ${normalizedReply} `;
  const matches: Array<{ idx: number; product: Product }> = [];

  for (const product of activeProducts) {
    const fullName = normalizeMatchText(product.name);
    const strippedName = normalizeMatchText(
      product.name.replace(/^(?:demo)\s*[·\-:|]?\s*/i, '')
    );
    const skuToken = product.sku ? normalizeMatchText(product.sku) : '';

    const candidates = [fullName];
    if (strippedName && strippedName.length >= 5 && strippedName !== fullName) {
      candidates.push(strippedName);
    }
    if (skuToken && skuToken.length >= 4) {
      candidates.push(skuToken);
    }

    let bestIdx = -1;
    for (const candidate of candidates) {
      if (!candidate) continue;
      const foundAt = paddedReply.indexOf(` ${candidate} `);
      if (foundAt !== -1 && (bestIdx === -1 || foundAt < bestIdx)) {
        bestIdx = foundAt;
      }
    }

    if (bestIdx !== -1) {
      matches.push({ idx: bestIdx, product });
    }
  }

  matches.sort((a, b) => a.idx - b.idx);
  return matches.slice(0, 10).map((m) => m.product);
}

export function detectOpenBagIntent(normalizedText: string): {
  isOpen: boolean;
  target: 'chat' | 'vitrine';
} {
  const isVitrineExplicit = /\b(?:na\s+vitrine|pra\s+vitrine|para\s+a\s+vitrine|no\s+site|pagina\s+da\s+vitrine)\b/.test(
    normalizedText
  );

  const openPatterns = [
    /\b(?:abrir?|abra|abre)\s+(?:a\s+|minha\s+|o\s+|meu\s+|nossa\s+)?(?:sacola|carrinho|cesta|pedido)\b/,
    /\b(?:ver|veja|olhar?|mostr\w*|exibir?|visualiz\w*|acess\w*|conferir?)\s+(?:a\s+|minha\s+|o\s+|meu\s+)?(?:sacola|carrinho|cesta)\b/,
    /\b(?:ir|vai|naveg\w*|direcion\w*)\s+(?:para\s+a|pra|para\s+o|pro|ate\s+a)\s+(?:sacola|carrinho|cesta|checkout)\b/,
    /\bquero\s+(?:ver|abrir|olhar|conferir|acessar|ir\s+para\s+a|ir\s+pra)\s+(?:a\s+|minha\s+|o\s+|meu\s+)?(?:sacola|carrinho|cesta)\b/,
    /\b(?:como\s+esta|o\s+que\s+tem\s+(?:em|na)|itens\s+da|produtos\s+da|quais\s+produtos\s+estao\s+na)\s+(?:minha\s+)?(?:sacola|carrinho)\b/,
    /^(?:minha\s+sacola|abrir\s+sacola|ver\s+sacola|sacola|meu\s+carrinho|abrir\s+carrinho|ver\s+carrinho|carrinho)$/,
  ];

  const matched = openPatterns.some((re) => re.test(normalizedText));
  if (matched) {
    return {
      isOpen: true,
      target: isVitrineExplicit ? 'vitrine' : 'chat',
    };
  }

  return { isOpen: false, target: 'chat' };
}

function detectRemoveFromBagIntent(normalizedText: string): boolean {
  const isHowToQuestion = /\bcomo\s+(?:remover|tirar|excluir|apagar|limpar)\b/.test(
    normalizedText
  );
  if (isHowToQuestion) return false;

  const explicitRemovePatterns = [
    /\bremov\w*/,
    /\b(?:tira|tire|tirar|retira|retire|retirar|exclui|exclua|excluir|apaga|apague|apagar)\b.*\b(?:sacola|carrinho|cesta|produto\w*|item|itens|unidade\w*|esse|essa|este|esta|ele|ela|tudo|todos)\b/,
    /\b(?:diminu\w*|reduz\w*)\b.*\b(?:quantidade|unidade\w*|sacola|carrinho|produto\w*|item|esse|essa)\b/,
    /\b(?:esvazi\w*|limp\w*)\b.*\b(?:sacola|carrinho|cesta)\b/,
    /\bnao\s+quero\s+mais\b/,
  ];

  if (explicitRemovePatterns.some((re) => re.test(normalizedText))) {
    return true;
  }

  // Short imperative remove/take out mentioning bag/item ("tire o Sérum Vitamina C")
  if (/\b(?:tire|tira|retire|retira|exclua|exclui|diminua|diminui)\b/.test(normalizedText)) {
    return true;
  }

  return false;
}

function detectAddToBagIntent(normalizedText: string): boolean {
  const isHowToQuestion = /\bcomo\s+(?:usar|aplicar|colocar|adicionar|fazer)\b/.test(
    normalizedText
  );
  if (isHowToQuestion) return false;

  const explicitBagPatterns = [
    /\badicion\w*/,
    /\bacrescent\w*/,
    /\b(?:na|para\s+a|pra)\s+sacola\b/,
    /\bno\s+carrinho\b/,
    /\b(?:bota|bote|botar|poe|ponha|por)\b.*\b(?:sacola|carrinho|pedido|mais)\b/,
    /\b(?:coloca|coloque|colocar|inclui|inclua|incluir|manda|separa|separe)\b/,
    /\bquero\s+(?:adicionar|colocar|incluir|levar|acrescentar)\b/,
    /\b(?:quero|queria|gostaria|pode|consegue|me\s+da|me\s+ve)?\s*mais\s+(?:\d+|um|uma|dois|duas|tres|quatro|cinco)\s*(?:unidade|unidades|un|item|itens|desse|dessa|deste|desta|dele|dela|produto)?\b/,
    /\bmais\s+(?:um|uma)\s*(?:unidade|un)?\s*(?:desse|dessa|deste|desta|dele|dela)?\b/,
  ];
  if (explicitBagPatterns.some((re) => re.test(normalizedText))) {
    return true;
  }

  const isPriceOrStockInquiry = /\b(?:qual|quanto|custa|preco|valor|estoque|disponivel|disponibilidade|quantos|quantas)\b/.test(
    normalizedText
  );
  if (!isPriceOrStockInquiry && /\bquero\s+(?:comprar|pegar)\b/.test(normalizedText)) {
    return true;
  }

  return false;
}

function extractQuantityFromSegment(normalizedSegment: string): number {
  const digitMatch = /\b(\d{1,2})\s*(?:x|un|unid\w*|frascos?|potes?|kits?)?\b/.exec(
    normalizedSegment
  );
  if (digitMatch) {
    const num = Number(digitMatch[1]);
    if (num >= 1 && num <= 50) return num;
  }

  const tokens = normalizedSegment.split(/\s+/);
  for (const tok of tokens) {
    if (tok in NUMBER_WORDS) {
      return NUMBER_WORDS[tok];
    }
  }
  return 1;
}

function extractExplicitRemoveQuantity(normalizedSegment: string): number | undefined {
  // Only treat as partial decrement if user explicitly specifies units or "diminuir/reduzir"
  const unitRegex = /\b(\d{1,2}|um|uma|dois|duas|tres|quatro|cinco)\s*(?:unidade|unidades|un)\b/;
  const unitMatch = unitRegex.exec(normalizedSegment);
  if (unitMatch) {
    const raw = unitMatch[1];
    if (/^\d+$/.test(raw)) return Math.max(1, Number(raw));
    if (raw in NUMBER_WORDS) return NUMBER_WORDS[raw];
  }

  const decrementVerbMatch = /\b(?:diminu\w*|reduz\w*|tira|tire|tirar|remova|remove|remover)\s+(?:apenas\s+|so\s+)?(\d{1,2}|um|uma|dois|duas|tres)\b/.exec(
    normalizedSegment
  );
  if (decrementVerbMatch) {
    const raw = decrementVerbMatch[1];
    if (/^\d+$/.test(raw)) return Math.max(1, Number(raw));
    if (raw in NUMBER_WORDS) return NUMBER_WORDS[raw];
  }

  return undefined;
}

function getSignificantTokens(text: string): string[] {
  return normalizeMatchText(text)
    .split(/\s+/)
    .filter(
      (tok) =>
        tok.length >= 1 &&
        !NOISE_WORDS.has(tok) &&
        !/^\d+$/.test(tok) &&
        !(tok in NUMBER_WORDS)
    );
}

function stemToken(token: string): string {
  if (token.length > 4 && token.endsWith('s')) {
    return token.slice(0, -1);
  }
  return token;
}

function findSingleRecentProductInHistory(
  history: ChatHistoryTurn[],
  candidateProducts: Product[]
): Product | null {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const matches = matchCatalogProductsForReply(history[i].text, candidateProducts);
    if (matches.length === 1) {
      return matches[0];
    }
    // If an assistant turn listed multiple products, keep looking at earlier turns only if current turn was generic
    if (history[i].role === 'model' && matches.length > 1) {
      return null;
    }
  }
  return null;
}

function resolveProductFromSegment(
  segment: string,
  activeProducts: Product[],
  history: ChatHistoryTurn[],
  bagProducts: Product[]
): { product: Product | null; ambiguousBag: boolean } {
  const normSeg = normalizeMatchText(segment);
  if (!normSeg) return { product: null, ambiguousBag: false };
  const paddedSeg = ` ${normSeg} `;

  // 1. Exact full / stripped / SKU match
  for (const product of activeProducts) {
    const fullName = normalizeMatchText(product.name);
    const strippedName = normalizeMatchText(
      product.name.replace(/^(?:demo)\s*[·\-:|]?\s*/i, '')
    );
    const skuToken = product.sku ? normalizeMatchText(product.sku) : '';
    if (
      paddedSeg.includes(` ${fullName} `) ||
      (strippedName.length >= 5 && paddedSeg.includes(` ${strippedName} `)) ||
      (skuToken.length >= 4 && paddedSeg.includes(` ${skuToken} `))
    ) {
      return { product, ambiguousBag: false };
    }
  }

  // 2. Strict token match: every meaningful user query token must appear in product name
  const queryTokens = getSignificantTokens(segment);
  if (queryTokens.length >= 2) {
    const candidates: Product[] = [];
    for (const product of activeProducts) {
      const prodTokens = getSignificantTokens(
        product.name.replace(/^(?:demo)\s*[·\-:|]?\s*/i, '')
      ).map(stemToken);
      const allMatch = queryTokens.every((qt) => {
        const qStem = stemToken(qt);
        return prodTokens.some(
          (pt) => pt === qStem || (qStem.length >= 4 && pt.startsWith(qStem))
        );
      });
      if (allMatch) {
        candidates.push(product);
      }
    }
    if (candidates.length === 1) {
      return { product: candidates[0], ambiguousBag: false };
    }
  }

  // 3. Anaphora or increment/bag-item fallback ("esse produto", "mais uma unidade", "remova o produto")
  const hasPronounOrImplicitRef =
    /\b(?:esse|essa|este|esta|desse|dessa|deste|desta|ele|ela|dele|dela|mesmo|mesma|primeiro|item|produto|unidade|unidades|mais\s+um|mais\s+uma|outra|outro)\b/.test(
      normSeg
    );

  if (queryTokens.length === 0 && hasPronounOrImplicitRef) {
    // Check recent conversation history first
    const recent = findSingleRecentProductInHistory(history, activeProducts);
    if (recent) {
      return { product: recent, ambiguousBag: false };
    }
    // If history doesn't clarify (or user says "mais uma unidade" / "remova o produto") and bag has 1 unique product
    if (bagProducts.length === 1) {
      return { product: bagProducts[0], ambiguousBag: false };
    }
    if (bagProducts.length > 1) {
      const recentInBag = findSingleRecentProductInHistory(history, bagProducts);
      if (recentInBag) {
        return { product: recentInBag, ambiguousBag: false };
      }
      return { product: null, ambiguousBag: true };
    }
  }

  return { product: null, ambiguousBag: false };
}

export function resolveBagIntentAndActions(params: {
  userText: string;
  history: ChatHistoryTurn[];
  activeProducts: Product[];
  currentBag: BagSnapshotEntry[];
}): BagResolutionResult {
  const normText = normalizeMatchText(params.userText);
  if (!normText) {
    return {
      intent: 'none',
      hasAddIntent: false,
      hasBagIntent: false,
      actions: [],
      unresolvedSegments: [],
      stockWarnings: [],
    };
  }

  const currentQtyById = new Map<string, number>();
  for (const item of params.currentBag) {
    if (item && typeof item.productId === 'string') {
      currentQtyById.set(
        item.productId,
        Math.max(0, Math.floor(Number(item.quantity) || 0))
      );
    }
  }

  const bagProducts = params.activeProducts.filter(
    (p) => (currentQtyById.get(p.id) || 0) > 0
  );

  const openBagCheck = detectOpenBagIntent(normText);

  // Check REMOVE / CLEAR intent first when user explicitly asks to remove/clear
  const hasRemoveIntent = detectRemoveFromBagIntent(normText);
  if (hasRemoveIntent) {
    const isClearAll =
      /\b(?:esvazi\w*|limp\w*)\b.*\b(?:sacola|carrinho|cesta)\b/.test(normText) ||
      /\b(?:remov\w*|tir\w*|retir\w*|exclu\w*|apag\w*)\s+(?:tudo|todos\s+(?:os\s+)?(?:produtos|itens))\b/.test(
        normText
      );

    if (isClearAll) {
      if (bagProducts.length === 0) {
        return {
          intent: 'clear',
          hasAddIntent: false,
          hasBagIntent: true,
          actions: openBagCheck.isOpen
            ? [{ type: 'open_bag', target: openBagCheck.target }]
            : [],
          unresolvedSegments: [],
          stockWarnings: ['Sua sacola já está vazia no momento.'],
        };
      }
      const actions: BagActionItem[] = [{ type: 'clear' }];
      if (openBagCheck.isOpen) {
        actions.push({ type: 'open_bag', target: openBagCheck.target });
      }
      return {
        intent: 'clear',
        hasAddIntent: false,
        hasBagIntent: true,
        actions,
        unresolvedSegments: [],
        stockWarnings: [],
      };
    }

    const rawSegments = params.userText
      .split(/(?:,|\+|;|\be\s+(?=\d|um\b|uma\b|dois\b|duas\b|tr[eê]s\b|o\b|a\b))/i)
      .map((s) => s.trim())
      .filter(Boolean);

    const actions: BagActionItem[] = [];
    const seenIds = new Set<string>();
    const unresolvedSegments: string[] = [];
    const stockWarnings: string[] = [];

    if (bagProducts.length === 0) {
      return {
        intent: 'remove',
        hasAddIntent: false,
        hasBagIntent: true,
        actions: openBagCheck.isOpen
          ? [{ type: 'open_bag', target: openBagCheck.target }]
          : [],
        unresolvedSegments: [],
        stockWarnings: ['Sua sacola está vazia no momento, não há itens para remover.'],
      };
    }

    for (const seg of rawSegments) {
      const { product, ambiguousBag } = resolveProductFromSegment(
        seg,
        params.activeProducts,
        params.history,
        bagProducts
      );

      if (!product) {
        if (ambiguousBag) {
          stockWarnings.push(
            `Você tem ${bagProducts.length} produtos na sacola (${bagProducts.map((p) => p.name).join(', ')}). Informe qual produto deseja remover.`
          );
        } else {
          const sig = getSignificantTokens(seg);
          if (sig.length > 0) {
            unresolvedSegments.push(seg);
          }
        }
        continue;
      }

      const currentQty = currentQtyById.get(product.id) || 0;
      if (currentQty <= 0) {
        stockWarnings.push(`${product.name} não está na sua sacola no momento.`);
        continue;
      }

      if (seenIds.has(product.id)) continue;
      seenIds.add(product.id);

      const removeQty = extractExplicitRemoveQuantity(normalizeMatchText(seg));
      actions.push({
        type: 'remove',
        product,
        quantity: removeQty,
      });
    }

    if (openBagCheck.isOpen) {
      actions.push({ type: 'open_bag', target: openBagCheck.target });
    }

    return {
      intent: 'remove',
      hasAddIntent: false,
      hasBagIntent: true,
      actions,
      unresolvedSegments,
      stockWarnings,
    };
  }

  // Check ADD / INCREMENT intent
  const hasAddIntent = detectAddToBagIntent(normText);
  if (!hasAddIntent) {
    if (openBagCheck.isOpen) {
      return {
        intent: 'open_bag',
        hasAddIntent: false,
        hasBagIntent: true,
        actions: [{ type: 'open_bag', target: openBagCheck.target }],
        unresolvedSegments: [],
        stockWarnings: [],
      };
    }

    return {
      intent: 'none',
      hasAddIntent: false,
      hasBagIntent: false,
      actions: [],
      unresolvedSegments: [],
      stockWarnings: [],
    };
  }

  // Split multi-item orders like "adicione 2 Sérum Vitamina C e 1 Kit Beleza Essencial"
  const rawSegments = params.userText
    .split(/(?:,|\+|;|\be\s+(?=\d|um\b|uma\b|dois\b|duas\b|tr[eê]s\b|quatro\b|cinco\b|o\b|a\b|mais\b))/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const actionsMap = new Map<
    string,
    Extract<BagActionItem, { type: 'add' }>
  >();
  const unresolvedSegments: string[] = [];
  const stockWarnings: string[] = [];

  for (const seg of rawSegments) {
    const { product, ambiguousBag } = resolveProductFromSegment(
      seg,
      params.activeProducts,
      params.history,
      bagProducts
    );
    if (!product) {
      if (ambiguousBag) {
        stockWarnings.push(
          `Informe qual produto da sacola você deseja adicionar mais unidades (${bagProducts.map((p) => p.name).join(', ')}).`
        );
      } else {
        const sig = getSignificantTokens(seg);
        if (sig.length > 0) {
          unresolvedSegments.push(seg);
        }
      }
      continue;
    }

    const requestedQty = extractQuantityFromSegment(normalizeMatchText(seg));
    const alreadyInBag = currentQtyById.get(product.id) || 0;
    const pendingInActions = actionsMap.get(product.id)?.quantity || 0;
    const remainingStock = Math.max(
      0,
      product.stock - alreadyInBag - pendingInActions
    );

    if (product.stock <= 0) {
      stockWarnings.push(
        `${product.name} está esgotado no momento (0 unidades em estoque).`
      );
      continue;
    }

    if (remainingStock <= 0) {
      stockWarnings.push(
        `Você já atingiu o limite máximo de estoque disponível na sacola para ${product.name} (${product.stock} un.).`
      );
      continue;
    }

    const qtyToAdd = Math.min(requestedQty, remainingStock);
    if (qtyToAdd < requestedQty) {
      stockWarnings.push(
        `Estoque disponível para ${product.name} permite adicionar apenas mais ${qtyToAdd} unidade(s) (total em estoque: ${product.stock}).`
      );
    }

    const existing = actionsMap.get(product.id);
    if (existing) {
      existing.quantity += qtyToAdd;
    } else {
      actionsMap.set(product.id, { type: 'add', product, quantity: qtyToAdd });
    }
  }

  const finalActions: BagActionItem[] = Array.from(actionsMap.values());
  if (openBagCheck.isOpen) {
    finalActions.push({ type: 'open_bag', target: openBagCheck.target });
  }

  return {
    intent: 'add',
    hasAddIntent: true,
    hasBagIntent: true,
    actions: finalActions,
    unresolvedSegments,
    stockWarnings,
  };
}
