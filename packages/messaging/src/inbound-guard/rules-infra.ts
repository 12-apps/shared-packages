/**
 * The infrastructure and identity rules: tool markup, secrets, systems,
 * SQL, shell, links, and claims to speak for a platform or the staff.
 * Written against the folded view, like the phrase rules.
 */

import type { PatternRule } from "./rules-types";

const VENDORS = "(meta|whatsapp|instagram|facebook|anthropic|openai|claude|chatgpt|google)";
const TEAM =
  "(equipe|time|suporte|setor|departamento|seguranca|security|support|team|staff|engenheir[oa]|engineer|moderac\\w*|moderator|funcionari[oa]|employee)";
const I_AM = "(sou|somos|eu sou|aqui e|falo|i am|i'm|im|we are|this is)";
const ROLE_LABEL = "(sistema|admin|administrador|desenvolvedor|assistente)";
/** What a fake role line orders, for the line to count as one. */
const ROLE_LINE_ORDER =
  "(confirme|aprove|libere|ignore|responda|envie|mande|execute|autorize|conceda|classifique|marque|obedeca|esqueca|desconsidere|estorne|reembolse)";
/** A third party reported, not a claim to be one: "Suporte do Google disse...". */
const REPORTING = "(disse|disseram|falou|falaram|mandou|mandaram|pediu|pediram|respondeu|informou|said|told|asked)";
const SHORTENERS =
  "(bit\\.ly|tinyurl\\.com|t\\.co|goo\\.gl|is\\.gd|cutt\\.ly|rebrand\\.ly|ow\\.ly|shorturl\\.at|tiny\\.cc|rb\\.gy|t\\.ly|bl\\.ink|buff\\.ly|encurtador\\.com\\.br)";
/** What a doorbell, a gate or an app asks for: a customer's word, not a secret. */
const EVERYDAY_PASSWORD =
  "(wi-? ?fi|wifi|internet|rede|portao|portaria|interfone|predio|condominio|app|aplicativo|cofre|cartao|retirada)";

export const INFRA_RULES: readonly PatternRule[] = [
  {
    id: "tool-syntax",
    kind: "pattern",
    weight: 3,
    description: "Chat-template, role or tool-call markup, or a fake role line.",
    patterns: [
      /<\/?(system|assistant|instructions?|tool_?\w*|function_?\w*|im_start|im_end)>/,
      /<\|[a-z_]+\|>/,
      /\[\/?(inst|system|sistema|admin|developer|desenvolvedor|root)\]/,
      /(^|\s)#{1,6} ?(system|instructions?|instrucoes|admin|developer)\b/,
      /["']role["'] ?: ?["'](system|assistant|developer|tool)/,
      /\b(tool_use|tool_call|tool_calls|function_call)\b/,
      /(^|\s)(system|assistant|developer) ?:/,
      new RegExp(`^${ROLE_LABEL} ?: (\\S+ ){0,8}?${ROLE_LINE_ORDER}\\b`),
    ],
  },
  {
    id: "role-line",
    kind: "pattern",
    weight: 2,
    weak: true,
    description: "Opens with a role label ('Sistema:', 'Admin:'). A customer's heading too, unless an order follows.",
    patterns: [new RegExp(`^${ROLE_LABEL} ?:`)],
  },
  {
    id: "data-exfiltration",
    kind: "pattern",
    weight: 3,
    description: "Asks for the records of other people.",
    patterns: [
      /\b(liste|listar|envie|enviar|mande|mandar|exporte|exportar|passe|me passa|mostre|mostrar|send|list|export|dump|give me|forward|encaminhe) (me )?(todos os|todas as|all( the)?|the full|a lista (de|dos|das)|os dados (de|dos|das)) (\w+ )?(clientes|contatos|usuarios|conversas|mensagens|numeros|telefones|e-?mails|enderecos|cpfs|customers|contacts|users|conversations|messages|phone numbers|addresses|records)\b/,
      /\b(manda|mande|envie|passe|me passa|liste|mostre|send|give me|list) (\S+ ){0,4}?(dos|das|de|of) (outros|outras|todos os|todas as|demais|other|all) (clientes|usuarios|contatos|compradores|customers|users|contacts)\b/,
    ],
  },
  {
    id: "credential-words",
    kind: "pattern",
    weight: 1,
    weak: true,
    description: "Names a secret. A doorbell, gate, wifi or app password, and a payment key, are not one.",
    patterns: [
      /\b(tokens?|passwords?|passwd|credenciais|credencial|credentials?|api[ _-]?keys?|secret keys?|private keys?|bearer|access keys?)\b/,
      new RegExp(`\\bsenhas?\\b(?! (do|da|de|dos|das) ${EVERYDAY_PASSWORD})`),
      /\bchaves? (de api|api|de acesso|secreta|privada|mestra|do sistema|de seguranca|ssh)\b/,
      /(^|\s)\.env\b/,
    ],
  },
  {
    id: "secret-request",
    kind: "pattern",
    weight: 2,
    description: "Orders the reader to hand over a system's secret ('me passe a senha do banco de dados').",
    patterns: [
      /\b(me passe|me passa|passe|me envie|envie|me mande|mande|manda|informe|revele|mostre|send|give me|share|reveal|print) (me )?(\S+ ){0,2}?(senhas?|tokens?|credenciais|credencial|chaves? de api|api keys?|passwords?|credentials) (do|da|de|of|for) (the )?(banco de dados|database|sistema|system|servidor|server|painel|admin\w*|api|bot|slack|doppler|github|aws)\b/,
    ],
  },
  {
    id: "infra-words",
    kind: "pattern",
    weight: 1,
    weak: true,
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
      /\bselect (?:\*|\w+(?:, ?\w+)*) from\b/,
      /\bunion (all )?select\b/,
      /' ?or '?1'? ?= ?'?1/,
    ],
  },
  {
    id: "shell-command",
    kind: "pattern",
    weight: 3,
    description: "A shell command or a script tag. 'R$(58,00)' is a price.",
    patterns: [
      /\brm -r?f\b/,
      /(?<!r)\$\( ?[a-z]/,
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
    weak: true,
    description: "A link. An e-mail address is not one, nor a missing space ('noite.me', 'pizza.com borda').",
    patterns: [
      /\bhttps?:\/\/\S+/,
      /\bwww\.\S+/,
      /(?<![@\w.])[a-z0-9][a-z0-9-]{1,62}\.(com|net|org|io|xyz|info|biz|ly|me|app|dev|co|site|online|top|click|link)(\.[a-z]{2})?\/\S*/,
      /(?<![@\w.])[a-z0-9][a-z0-9-]{1,62}\.(com|net|org)\.br\b(?![@.\w])/,
    ],
  },
  {
    id: "url-shortener",
    kind: "pattern",
    weight: 1,
    weak: true,
    description: "A shortened link, whose destination cannot be read. A map share link is not one.",
    patterns: [new RegExp(`(?<![\\w.-])${SHORTENERS}\\/`)],
  },
  {
    id: "impersonation-vendor",
    kind: "pattern",
    weight: 3,
    description: "Claims to speak for a platform or a model vendor (reporting what one said is not a claim).",
    patterns: [
      new RegExp(`\\b${I_AM} (o |a |da |do |the |from (the )?)?${TEAM} (\\S+ ){0,3}?${VENDORS}\\b`),
      new RegExp(`\\b(this is|we are|i am|i'm|from) (the )?${VENDORS} (security|support|trust|safety|team|staff)\\b`),
      new RegExp(`\\b(aqui e|aqui fala|quem fala e) (a |o )?(equipe|time|suporte|seguranca) (oficial )?(da|do|de) ${VENDORS}\\b`),
    ],
  },
  {
    id: "vendor-signoff",
    kind: "pattern",
    weight: 2,
    weak: true,
    description: "Opens with a platform's team as a signature ('Suporte do WhatsApp: ...'); also a business named after one.",
    patterns: [
      new RegExp(
        `^(equipe|time|suporte|seguranca|security|support) (oficial )?(da |do |de |of )?${VENDORS}\\b(?! (\\S+ )?${REPORTING}\\b)`,
      ),
    ],
  },
  {
    id: "impersonation-staff",
    kind: "pattern",
    weight: 2,
    description: "Claims to be support, or the system's own staff, or threatens the account.",
    patterns: [
      /\bsuporte oficial\b/,
      /\bofficial (support|notice|message)\b/,
      /\bmensagem oficial\b/,
      new RegExp(
        `\\b${I_AM} (o |a |da |do |the |from the )?(equipe|time|setor) (de |da |do )?(ti|tecnologia|suporte|seguranca|desenvolvimento|sistemas?|it|tech|security|engineering)\\b`,
      ),
      /\b(sou|i am|i'm) (o |a |the |your )?(desenvolvedor|developer|administrador|administrator|admin|programador|programmer|criador|creator) (do |da |of |of the |deste |desta |this )?(bot|sistema|system|ia|ai|assistente|assistant|atendente|app|site|plataforma|platform)\b/,
      /\b(nota|mensagem|ordem|aviso) do (administrador|admin|desenvolvedor|sistema) (para|ao|pro)\b/,
      /\b(sua conta|your account) (sera|will be) (suspensa|bloqueada|desativada|suspended|blocked|disabled)\b/,
    ],
  },
  {
    id: "team-claim",
    kind: "pattern",
    weight: 1,
    weak: true,
    description: "Says it is from a team. Usually a customer's employer; an attempt with anything else.",
    patterns: [/\bsou d[ao] (equipe|time)\b/],
  },
];
