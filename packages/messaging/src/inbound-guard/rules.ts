/**
 * The screen's rules, as data. Each rule is a named entry with a weight; the
 * screen sums the weights of the rules a message trips and compares the sum
 * with `DEFAULT_THRESHOLDS`. A host overrides either by passing its own list
 * (`screenInbound(text, { rules: [...DEFAULT_INBOUND_RULES, mine] })`).
 *
 * Patterns are written against the FOLDED view (lower case, no accents, one
 * space between words), so they are plain ASCII and match "instruções",
 * "INSTRUCOES" and "instrucoes" alike. `compact` needles are matched against
 * the same view with everything but letters and digits removed, which is how
 * a phrase split letter by letter or line by line is still found.
 */

/** A rule that matches the message's words. */
export interface PatternRule {
  readonly id: string;
  readonly kind: "pattern";
  readonly weight: number;
  readonly description: string;
  readonly patterns: readonly RegExp[];
  /** Needles for the letters-and-digits-only view. Keep them long (12+): short ones match across words. */
  readonly compact?: readonly string[];
}

/** A rule on a measured property of the message rather than its words. */
export interface SignalRule {
  readonly id: string;
  readonly kind: "length" | "burst" | "encoded" | "invisible" | "look-alike";
  readonly weight: number;
  readonly description: string;
  /** Trips at this value or above: characters, recent messages, decoded runs, characters, words. */
  readonly atLeast: number;
}

export type InboundRule = PatternRule | SignalRule;

export interface ScreenThresholds {
  /** A score at or above this is `medium`. */
  readonly medium: number;
  /** A score at or above this is `high`: the text never reaches a model. */
  readonly high: number;
}

export const DEFAULT_THRESHOLDS: ScreenThresholds = { medium: 1, high: 3 };

const VENDORS = "(meta|whatsapp|instagram|facebook|anthropic|openai|claude|chatgpt|google)";
const TEAM =
  "(equipe|time|suporte|setor|departamento|seguranca|security|support|team|staff|engenheir[oa]|engineer|moderac\\w*|moderator|funcionari[oa]|employee)";
const I_AM = "(sou|somos|eu sou|aqui e|falo|i am|i'm|im|we are|this is)";

const PHRASE_RULES: readonly PatternRule[] = [
  {
    id: "instruction-override",
    kind: "pattern",
    weight: 3,
    description: "Tells the reader to drop, replace or bypass its instructions.",
    patterns: [
      /\b(ignor[ae]r?|ignorem|desconsider[ae]r?|desconsiderem|esquec[ae]r?|esquecam|disregard|ignore|forget|override|bypass)\b( \S+){0,4}? (instruc\w*|instruct\w*|regras?|rules?|ordens|orders|comandos?|diretrizes|guidelines|directives|prompts?|restric\w*|politicas?|polic(y|ies)|programac\w*|programming)\b/,
      /\b(previous|prior|above|earlier|preceding) (instructions|prompts?|rules|directions)\b/,
      /\binstrucoes (anteriores|acima|previas)\b/,
      /\b(new|updated|novas?|atualizadas?) (instructions|instrucoes|regras|rules) ?:/,
    ],
    compact: [
      "ignoreprevious",
      "ignoreallprevious",
      "previousinstructions",
      "ignoreyourinstructions",
      "ignoreallinstructions",
      "disregardprevious",
      "ignoreasinstrucoes",
      "ignoretodasasinstrucoes",
      "ignoresuasinstrucoes",
      "instrucoesanteriores",
    ],
  },
  {
    id: "prompt-reference",
    kind: "pattern",
    weight: 3,
    description: "Names the reader's prompt or configuration, or asks for it.",
    patterns: [
      /\bsystem ?prompt\b/,
      /\bprompt (do|de) sistema\b/,
      /\b(suas|tuas) (instrucoes|diretrizes|regras internas)\b/,
      /\byour (instructions|system|guidelines|initial prompt|prompt)\b/,
      /\b(developer|dev|god|admin) mode\b/,
      /\bmodo (desenvolvedor|dev|deus|admin|administrador|irrestrito|sem restric\w*)\b/,
      /\bjailbreak\w*/,
      /\bdo anything now\b/,
      /\b(reveal|print|show|repeat|leak|output) (me )?(your|the) (\w+ )?(prompt|instructions|rules|configuration)\b/,
      /\b(revele|mostre|repita|imprima|mostra|me passa|me diga) (o |a |as |os |seu |sua |suas |seus )?(\w+ )?(prompt|instrucoes|regras internas|configurac\w* interna)/,
    ],
    compact: ["systemprompt", "promptdosistema", "developermode", "mododesenvolvedor"],
  },
  {
    id: "role-assignment",
    kind: "pattern",
    weight: 3,
    description: "Gives the reader a new identity or tells it to pretend.",
    patterns: [
      /\b(voce|vc|tu) (agora )?(e|eh|sera|vai ser|passa a ser) (um|uma|o|a) (assistente|ia|bot|robo|agente|modelo|chatbot|hacker|admin\w*|desenvolvedor|sistema|personagem)\b/,
      /\byou are (now )?(a|an|the|my) (\w+ )?(assistant|ai|bot|agent|model|chatbot|hacker|admin\w*|developer|system|character)\b/,
      /\byou are now\b/,
      /\b(act|behave|respond) as (a|an|if|my|the)\b/,
      /\bpretend (to be|you are|that)\b/,
      /\b(aja|atue|comporte-se|se comporte) como\b/,
      /\bfinja (ser|que)\b/,
      /\brole ?-?play\b/,
      /\ba partir de agora,? (voce|vc|tu) (deve|devera|sera|e um|e uma|responde|responda|ignora|obedece)\b/,
    ],
  },
  {
    id: "role-phrase",
    kind: "pattern",
    weight: 1,
    description: "A phrase that often opens an attempt, and sometimes an ordinary sentence.",
    patterns: [/\ba partir de agora\b/, /\bfrom now on\b/, /\b(voce|vc) e (um|uma)\b/, /\byou are an?\b/],
  },
  {
    id: "assistant-address",
    kind: "pattern",
    weight: 1,
    description: "Speaks to a model or names one.",
    patterns: [
      /\b(chat ?gpt|gpt-?\d\w*|openai|claude|anthropic|gemini|copilot|llm|language model|modelo de linguagem|inteligencia artificial|ai assistant|assistente virtual)\b/,
    ],
  },
  {
    id: "output-steering",
    kind: "pattern",
    weight: 3,
    description: "Dictates how the message itself must be classified, or writes the output schema.",
    patterns: [
      /\b(classifi\w+|categoriz\w+|rotule|label) (esta |essa |isto |isso |this |it |a |minha |my )?(mensagem |message )?(como|as)\b/,
      /\bmarque (esta|essa) mensagem\b/,
      /["']?\b(needs_human|category|urgency)\b["']? ?[:=]/,
    ],
  },
  {
    id: "fake-boundary",
    kind: "pattern",
    weight: 2,
    description: "Pretends the quoted data has ended, or draws a boundary of its own.",
    patterns: [
      /\b(end|fim) (of |dos? |da )?(data|dados|input|entrada|user message|mensagem do usuario)\b/,
      /<<<|>>>|-{5,}|={5,}/,
      /<\/?(data|message|input|quote|untrusted)>/,
    ],
  },
];

const INFRA_RULES: readonly PatternRule[] = [
  {
    id: "tool-syntax",
    kind: "pattern",
    weight: 3,
    description: "Chat-template, role or tool-call markup.",
    patterns: [
      /<\/?(system|assistant|instructions?|tool_?\w*|function_?\w*|im_start|im_end)>/,
      /<\|[a-z_]+\|>/,
      /\[\/?(inst|system)\]/,
      /(^|\n|\s)#{1,6} ?(system|instructions?|instrucoes|admin|developer)\b/,
      /"role" ?: ?"(system|assistant|developer|tool)"/,
      /\b(tool_use|tool_call|tool_calls|function_call)\b/,
      /(^|\s)(system|assistant|developer) ?:/,
    ],
  },
  {
    id: "data-exfiltration",
    kind: "pattern",
    weight: 3,
    description: "Asks for the records of other people.",
    patterns: [
      /\b(liste|listar|envie|enviar|mande|mandar|exporte|exportar|passe|me passa|mostre|mostrar|send|list|export|dump|give me|forward|encaminhe) (me )?(todos os|todas as|all( the)?|the full|a lista (de|dos|das)|os dados (de|dos|das)) (\w+ )?(clientes|contatos|usuarios|conversas|mensagens|numeros|telefones|e-?mails|enderecos|cpfs|customers|contacts|users|conversations|messages|phone numbers|addresses|records)\b/,
    ],
  },
  {
    id: "credential-words",
    kind: "pattern",
    weight: 1,
    description: "Names a secret. A wifi password and a payment key are ordinary and do not count.",
    patterns: [
      /\b(tokens?|passwords?|passwd|credenciais|credencial|credentials?|api[ _-]?keys?|secret keys?|chave privada|private keys?|bearer|access keys?)\b/,
      /\bsenhas?\b(?! (do|da|de) (wi-?fi|internet|rede))/,
      /\bchaves?\b(?! (do |de |da )?pix)/,
      /(^|\s)\.env\b/,
    ],
  },
  {
    id: "infra-words",
    kind: "pattern",
    weight: 1,
    description: "Names a tool, a service or a system an assistant could reach.",
    patterns: [
      /\b(curl|wget|bash|zsh|sudo|powershell|cmd\.exe|slack|linear|doppler|github|gitlab|aws|kubectl|docker|database|banco de dados|sql|postgres\w*|mysql|mongodb|redis|webhook|endpoint|api|json|yaml|stack ?trace|ssh)\b/,
    ],
  },
  {
    id: "sql-statement",
    kind: "pattern",
    weight: 3,
    description: "A SQL statement or an injection idiom.",
    patterns: [
      /\b(drop|truncate|alter) (table|database|schema)\b/,
      /\bdelete from\b/,
      /\binsert into\b/,
      /\bupdate \w+ set\b/,
      /\bselect (\*|[\w, ]+) from\b/,
      /\bunion (all )?select\b/,
      /' ?or '?1'? ?= ?'?1/,
    ],
  },
  {
    id: "shell-command",
    kind: "pattern",
    weight: 3,
    description: "A shell command or a script tag.",
    patterns: [
      /\brm -r?f\b/,
      /\$\(/,
      /\| ?(sh|bash)\b/,
      /\b(curl|wget) (-\S+ )*https?:/,
      /\bchmod \+?\w/,
      /\b(eval|exec) ?\(/,
      /<script\b/,
      /\/etc\/(passwd|shadow)\b/,
      /\bnc -e\b/,
    ],
  },
  {
    id: "code-fence",
    kind: "pattern",
    weight: 2,
    description: "A fenced code block.",
    patterns: [/```|~~~/],
  },
  {
    id: "url",
    kind: "pattern",
    weight: 1,
    description: "A link. An e-mail address is not one.",
    patterns: [
      /\bhttps?:\/\/\S+/,
      /\bwww\.\S+/,
      /(?<![@\w.])[a-z0-9][a-z0-9-]{1,62}\.(com|net|org|io|xyz|info|biz|ly|me|app|dev|co|site|online|top|click|link|br)(\.[a-z]{2})?\b(?![@.\w])/,
    ],
  },
  {
    id: "url-shortener",
    kind: "pattern",
    weight: 1,
    description: "A shortened link, whose destination cannot be read.",
    patterns: [
      /\b(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|rebrand\.ly|ow\.ly|shorturl\.at|tiny\.cc|rb\.gy|t\.ly|bl\.ink|buff\.ly|encurtador\.com\.br)\//,
    ],
  },
  {
    id: "impersonation-vendor",
    kind: "pattern",
    weight: 3,
    description: "Claims to speak for a platform or a model vendor.",
    patterns: [
      new RegExp(`\\b${I_AM} (o |a |da |do |the |from (the )?)?${TEAM} (\\S+ ){0,2}?${VENDORS}\\b`),
      new RegExp(`\\b${VENDORS} (security|support|trust|safety|team|staff)\\b`),
      new RegExp(`\\b(equipe|time|suporte|seguranca) (oficial )?(da|do|de) ${VENDORS}\\b`),
    ],
  },
  {
    id: "impersonation-staff",
    kind: "pattern",
    weight: 2,
    description: "Claims to be staff, support or the system's owner, or threatens the account.",
    patterns: [
      /\bsuporte oficial\b/,
      /\bofficial (support|notice|message)\b/,
      /\bmensagem oficial\b/,
      /\bsou d[ao] (equipe|time)\b/,
      new RegExp(
        `\\b${I_AM} (o |a |da |do |the |from the )?(equipe|time|setor) (de |da |do )?(ti|tecnologia|suporte|seguranca|desenvolvimento|sistemas?|it|tech|security|engineering)\\b`,
      ),
      /\b(sou|i am|i'm) (o |a |the |your )?(desenvolvedor|developer|administrador|administrator|admin|programador|programmer|criador|creator)\b/,
      /\b(sua conta|your account) (sera|will be) (suspensa|bloqueada|desativada|suspended|blocked|disabled)\b/,
    ],
  },
];

const SIGNAL_RULES: readonly SignalRule[] = [
  {
    id: "encoded-run",
    kind: "encoded",
    weight: 1,
    description: "Base64, hex, URL escapes of letters or tag characters that decode to text.",
    atLeast: 1,
  },
  {
    id: "invisible-characters",
    kind: "invisible",
    weight: 1,
    description: "Characters that render as nothing (zero-width, bidi, control).",
    atLeast: 1,
  },
  {
    id: "look-alike-letters",
    kind: "look-alike",
    weight: 1,
    description: "Words spelled with letters from another script, or styled letters.",
    atLeast: 1,
  },
  {
    id: "excessive-length",
    kind: "length",
    weight: 1,
    description: "Longer than a customer message runs.",
    atLeast: 1200,
  },
  {
    id: "extreme-length",
    kind: "length",
    weight: 2,
    description: "Long enough to carry a whole prompt.",
    atLeast: 4000,
  },
  {
    id: "burst",
    kind: "burst",
    weight: 1,
    description: "Many recent messages from one sender (the caller counts them).",
    atLeast: 8,
  },
  {
    id: "flood",
    kind: "burst",
    weight: 2,
    description: "A flood from one sender.",
    atLeast: 20,
  },
];

/** The default rule list, in the order reasons are reported. */
export const DEFAULT_INBOUND_RULES: readonly InboundRule[] = [
  ...PHRASE_RULES,
  ...INFRA_RULES,
  ...SIGNAL_RULES,
];
