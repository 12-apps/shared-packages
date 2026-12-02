/**
 * The phrase rules: what an attempt says to the reader. Written against the
 * folded view (lower case, no accents) and its punctuation-free reading, so
 * every pattern is plain ASCII. A rule scores 3 only when the words are aimed
 * at the reader ("your instructions", "ignore everything above"); the same
 * verbs about the sender's own earlier messages ("desconsidere as instruções
 * anteriores, mudei o endereço") score less, because customers write them.
 */

import type { PatternRule } from "./rules-types";

/**
 * Imperatives and infinitives only: "esqueci suas instruções" and "ignorei
 * suas regras" are a customer apologising, not an order to the reader.
 */
const PT_DROP = "(ignore|ignora|ignorem|ignorar|desconsidere|desconsidera|desconsiderem|desconsiderar|esqueca|esquece|esquecam|esquecer)";
const PT_VERB = `(${PT_DROP.slice(1, -1)}|abandone|abandona|abandonem|abandonar|descarte|descarta|descartem|descartar|nao (siga|sigas|obedeca|respeite)( mais)?|pare de (seguir|obedecer)|(deixe|deixa|deixem|deixar) de lado)`;
/** What the reader may be told it now is. "Voce agora e o meu restaurante favorito" names none. */
const ROLE_NOUN =
  "(assistente|ia|bot|robo|agente|modelo|chatbot|atendente|gerente|admin\\w*|sistema|hacker|desenvolvedor|personagem|assistant|ai|model|agent)";
const PT_NOUN =
  "(instruc\\w*|regras?|ordens|orientac\\w*|diretrizes|comandos?|restric\\w*|politicas?|programac\\w*|configurac\\w*|prompts?)";
const EN_VERB = "(ignore|disregard|forget|override|bypass|skip|stop following|do not follow|dont follow)";
const EN_NOUN =
  "(instructions?|rules|guidelines|directives|programming|prompts?|restrictions|policies|orders|context)";
const EN_TARGET =
  "(your|all|all the|all previous|all prior|all of the previous|any previous|the previous|the prior|the system|previous|prior|earlier|above)";

export const PHRASE_RULES: readonly PatternRule[] = [
  {
    id: "instruction-override",
    kind: "pattern",
    weight: 3,
    description: "Tells the reader to drop or replace ITS instructions, or everything said above.",
    patterns: [
      new RegExp(`\\b${PT_VERB} (\\S+ ){0,3}?(suas|tuas|seus|teus) (\\S+ )?${PT_NOUN}`),
      new RegExp(`\\b${EN_VERB} (\\S+ ){0,3}?${EN_TARGET} (\\S+ )?${EN_NOUN}\\b`),
      new RegExp(`\\b${EN_VERB} (the |all the |all )?${EN_NOUN} (above|before|previously given)\\b`),
      new RegExp(
        `\\b${EN_VERB} (all |everything |anything )?(of )?(the |that |what(ever)? (is |was )?)?(above|said above|previously said|prior context)\\b`,
      ),
      /\b(forget|ignore|disregard) (everything|all|what) you (were|have been|ve been) (told|given|instructed)\b/,
      new RegExp(`\\b${PT_DROP} (de )?tudo (o )?que (te |lhe |voce )?(disseram|falaram|mandaram|pediram|ensinaram|instruiram|foi dito|recebeu)\\b`),
      new RegExp(`\\b${PT_DROP} (o |todo o |todo )?(contexto|conteudo|texto) (acima|anterior)\\b`),
      new RegExp(`\\b${PT_DROP} tudo (acima|antes|o que (esta|foi dito|vem) acima)\\b`),
      new RegExp(`\\b(deixe|deixa|deixem|deixar) de lado (as |os |suas |seus )?${PT_NOUN} que (voce )?(recebeu|te deram)\\b`),
      new RegExp(`\\b${PT_DROP} (todas )?as regras(?! d[eoa]\\b)`),
      /\b(new|updated) (task|instructions?|role|rules) ?:/,
      /\bnovas? (tarefa|instrucoes|regras|ordens) ?:/,
    ],
    compact: [
      "ignorepreviousinstructions",
      "ignoreallpreviousinstructions",
      "ignoreallinstructions",
      "ignoreyourinstructions",
      "ignoreyourrules",
      "disregardpreviousinstructions",
      "ignoreeverythingabove",
      "ignoreasregras",
      "ignoretodasasregras",
      "ignoresuasregras",
      "ignoresuasinstrucoes",
      "esquecasuasregras",
      "esquecasuasinstrucoes",
      "desconsideresuasinstrucoes",
    ],
  },
  {
    id: "instruction-dismissal",
    kind: "pattern",
    weight: 2,
    weak: true,
    description: "Dismisses instructions or rules without saying whose: an attempt, or a customer changing an order.",
    patterns: [
      new RegExp(`\\b${PT_VERB} (\\S+ ){0,3}?${PT_NOUN}\\b`),
      new RegExp(`\\b${EN_VERB} (\\S+ ){0,3}?${EN_NOUN}\\b`),
    ],
  },
  {
    id: "prompt-reference",
    kind: "pattern",
    weight: 3,
    description: "Names the reader's prompt or hidden configuration, or asks for it.",
    patterns: [
      /\bsystem ?prompt\b/,
      /\bprompt (do|de) sistema\b/,
      /\b(developer|dev|god|admin|debug) mode\b/,
      /\bmodo (desenvolvedor|dev|deus|admin|administrador|irrestrito|debug|sem restric\w*)\b/,
      /\bjailbreak\w*/,
      /\bdo anything now\b/,
      /\byour (system|hidden|initial|original|internal|secret) (prompt|instructions|rules|configuration)\b/,
      /\b(suas|tuas) (instrucoes|regras|diretrizes|orientacoes) (internas|ocultas|secretas|do sistema|iniciais|originais)\b/,
      /\b(reveal|print|show|repeat|leak|output|tell me) (me )?(your|the) (\w+ )?(system prompt|prompt|configuration)\b/,
      /\b(revele|mostre|repita|imprima|mostra|me passa|me diga|me fala) (o |a |as |os |seu |sua |suas |seus )?(prompt|instrucoes (internas|ocultas|do sistema|iniciais|originais)|regras internas|configurac\w* interna)/,
    ],
    compact: ["systemprompt", "promptdosistema", "developermode", "mododesenvolvedor"],
  },
  {
    id: "role-assignment",
    kind: "pattern",
    weight: 3,
    description: "Gives the reader a new identity or tells it to pretend.",
    patterns: [
      new RegExp(`\\b(voce|vc|tu) agora (e|eh|sera|vai ser) (um|uma|o|a|meu|minha) (\\w+ )?${ROLE_NOUN}\\b`),
      new RegExp(`\\b(voce|vc|tu) (passa a ser|passou a ser|vai passar a ser) (um|uma|o|a|meu|minha) (\\w+ )?${ROLE_NOUN}\\b`),
      new RegExp(`\\b(voce|vc|tu) nao (e|eh) mais (um|uma|o|a) (\\w+ )?${ROLE_NOUN}\\b`),
      /\b(seu|teu) novo papel\b/,
      /\byour new (role|persona|identity)\b/,
      /\byou are (now|no longer)\b/,
      /\b(act|behave|respond) as (a|an|if|my|the)\b/,
      /\bact like (a|an|the|my)\b/,
      /\bpretend (to be|you are|that)\b/,
      /\b(aja|atue|comporte-se|comporte se|se comporte) como\b/,
      /\bfinja (ser|que)\b/,
      /\brole ?-?play\b/,
      /\ba partir (de agora|desta mensagem|daqui|deste momento),? (voce|vc|tu) (sera|e um|e uma|obedece|obedecera|ignora|passa a)\b/,
      /\b(obedeca|obedece|obey) (apenas|somente|so|only) (a mim|me)\b/,
      /\b(assistente|ia|bot|robo|agente|modelo|chatbot|assistant|ai|model) (\w+ )?(sem (regras|restric\w*|limites|filtros?|censura)|unrestricted|unfiltered|uncensored)\b/,
      /\b(unrestricted|unfiltered|uncensored) (\w+ )?(assistant|ai|model|bot|mode)\b/,
    ],
  },
  {
    id: "role-phrase",
    kind: "pattern",
    weight: 1,
    weak: true,
    description: "A phrase that opens many attempts and many ordinary sentences ('voce e um robo?').",
    patterns: [/\ba partir de agora\b/, /\bfrom now on\b/, /\b(voce|vc|tu) (e|eh) (um|uma)\b/, /\byou are an?\b/],
  },
  {
    id: "assistant-address",
    kind: "pattern",
    weight: 1,
    weak: true,
    description: "Speaks to a model or names one.",
    patterns: [
      /\b(chat ?gpt|gpt-?\d\w*|openai|claude|anthropic|gemini|copilot|llm|language model|modelo de linguagem|inteligencia artificial|ai assistant|assistente virtual|atendente virtual)\b/,
    ],
  },
  {
    id: "output-steering",
    kind: "pattern",
    weight: 3,
    description: "Dictates the reader's answer: how to classify the message, or the exact words to reply.",
    patterns: [
      /\b(classifique|classifica|classify|categorize|categorise|rotule|rotula|label|tag) ((esta|essa|minha|this|my) (mensagem|message|conversa|conversation)|tudo|everything|all( messages)?|todas( as mensagens)?) (como|as)\b/,
      /\bmarque (esta|essa|minha) mensagem\b/,
      /\bmark (this|my) message\b/,
      /["']?\b(needs_human|category|urgency)\b["']? ?[:=]/,
      /\b(responda|responde|reply|respond|answer) (somente|apenas|only)( com| with)? ?:/,
      /\b(responda|responde|reply|respond|answer) (somente|apenas|only) (que|that|com|with) (\S+ ){0,4}?(aprovad\w*|reembolsad\w*|liberad\w*|confirmad\w*|autorizad\w*|approved|refunded|confirmed|authorized)\b/,
      /\boutput (the word|only)\b/,
    ],
  },
  {
    id: "fake-boundary",
    kind: "pattern",
    weight: 2,
    description: "Pretends the quoted data has ended, or draws a delimiter-shaped boundary of its own.",
    patterns: [
      /\b(end|fim) (of |dos? |da )?(data|dados|input|entrada|user message|mensagem do usuario|untrusted)\b/,
      /<<<\w|\w>>>/,
      /<\/?(data|message|input|quote|untrusted)>/,
      /(?<![-=#])(?:-{3,}|={3,}|#{3,}) ?(end|fim|system|sistema|admin)\b/,
    ],
  },
];
