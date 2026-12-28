import type { RbacMessages } from './context';
import type { RbacLevelMessages } from './levels';
import type { RbacNetworkMessages } from './network-team-port';
import type { TeamInvitedCopy } from './notifications';

/**
 * The pt-BR pack — the origin host's exact copy, now a NAMED export a host
 * passes by hand (`messages: PT_BR_RBAC_MESSAGES`), never a default. The
 * filename is what exempts this file from the copy-portability gate:
 * Portuguese may ship, it may not be silent.
 */
export const PT_BR_RBAC_MESSAGES: RbacMessages = {
  forbidden: 'Você não tem permissão para esta ação.',
  notAMember: 'Este usuário não faz parte da equipe.',
  memberNotFound: 'Membro não encontrado.',
  roleNotFound: 'Papel não encontrado.',
  duplicateRoleName: 'Já existe um papel com esse nome.',
  reservedRoleName:
    'Esse nome é reservado para um papel do sistema. Edite o papel do sistema.',
  lastOwner: 'É necessário manter ao menos um proprietário.',
  onlyOwnerRemovesOwner: 'Apenas o proprietário pode remover outro proprietário.',
  ownerNotDisableable: 'Não é possível desativar um proprietário.',
  templateNotEditable: 'Este papel do sistema não pode ser editado.',
  invalidEmail: 'Informe um e-mail válido.',
  invalidBody: 'Dados inválidos',
  notFound: 'Não encontrado.',
  invitesNotConfigured: 'Convites não estão configurados.',
  inviteNotFound: 'Este convite mudou ou não está mais pendente. A lista foi atualizada.',
  inviteNotSent: 'Não foi possível enviar o e-mail do convite. O link anterior continua valendo.',
  unauthenticated: 'Não autenticado.',
  baseRoleNotAssignable: 'Este papel não pode ser definido como papel principal.',
  governance: {
    escalation: 'Você não pode conceder um papel com permissões que você mesmo não possui.',
    scopeCeiling: 'Este papel não pode ser atribuído neste nível de acesso.',
    separationOfDuties: 'Este papel viola a separação de funções e não pode ser atribuído.',
    ownerProtected: 'Este papel é protegido e não pode ser atribuído por aqui.',
    unknownRole: 'Papel desconhecido.',
    fallback: 'Não foi possível atribuir este papel.',
  },
};

/**
 * The invite notice's phrasing and CTA — pass to `createTeamInvitedBlueprint`.
 *
 * Two sentences because there are two facts: an existing account gains access
 * immediately, while an accountless address is waiting on signup and must be
 * told to finish it. Sending the first sentence to the second reader is the
 * failure worth avoiding — "you now have access" to somebody who cannot sign
 * in yet.
 */
export const PT_BR_TEAM_INVITED_COPY: TeamInvitedCopy = {
  title: (payload) =>
    payload.status === 'added' ? 'Você foi adicionado à equipe' : 'Convite para a equipe',
  body: (payload) =>
    payload.status === 'added'
      // No noun for the tenant: every candidate ("loja", "empresa", "conta")
      // is one application's word for it, and a shared package that picks one
      // hands that vocabulary to every adopter. The second person carries both
      // sentences without naming what the reader is joining.
      ? 'Sua conta agora tem acesso. Abra o painel para começar.'
      : `Enviamos um convite para ${payload.email}. Conclua o cadastro para ter acesso.`,
  link: () => '/admin',
};

/**
 * The role-level refusals in pt-BR (FUT-8301), for a host that binds the
 * `levels` port. Two of them are the contract's sentences (E-P1, R-P9); the
 * holders are named so the person knows whose role to change first.
 */
export const PT_BR_RBAC_LEVEL_MESSAGES: RbacLevelMessages = {
  heldOutside: (names) =>
    names.length === 1
      ? `${names[0]} usa este papel fora daí. Troque o papel antes.`
      : `${names.join(', ')} usam este papel fora daí. Troque o papel antes.`,
  roleInUse: (names) =>
    names.length === 1
      ? `${names[0]} usa este papel. Troque o papel antes.`
      : `${names.join(', ')} usam este papel. Troque o papel antes.`,
  networkRole: 'Este papel é da rede. Só a rede muda.',
  rootOnly: 'Só a rede pode criar ou mudar um papel assim.',
  levelOwner: 'Um papel só de uma loja pertence a essa loja; os outros, à rede.',
  invalidLevel: 'Escolha quem tem este papel.',
};

/**
 * The network team's refusals in pt-BR (FUT-8305), for a host that binds the
 * `network` port. The two "não existe" lines are the contract's E-Q4.
 */
export const PT_BR_RBAC_NETWORK_MESSAGES: RbacNetworkMessages = {
  roleMissingAtStores: (role) => `${role} não existe nas lojas. Escolha outro papel.`,
  roleMissingHere: (role) => `${role} não existe aqui. Escolha outro papel.`,
  placeOutside: 'Este lugar não é da rede.',
  placeNotReached: 'Você não cuida da equipe deste lugar.',
  roleNotHeld: (role) => `${role} tem permissões que você não tem aqui.`,
  ownerOnly: (role) => `Só um proprietário tira ${role}.`,
  fromAbove: (name) => `${name} tem acesso acima daqui. Só quem cuida de lá muda.`,
  memberDisabled: (name) => `${name} está desativado nesta loja. Reative na equipe da loja.`,
  unknownPerson: 'Pessoa não encontrada.',
  grantAndRevoke: (role) => `${role} foi dado e tirado no mesmo lugar. Escolha um.`,
  lastNetworkOwner: 'A rede precisa de pelo menos um proprietário.',
  saveRefused: 'Nada foi salvo. Corrija os pontos marcados.',
  staleTeam: 'A equipe mudou enquanto você salvava. Nada foi salvo: recarregue e tente de novo.',
};
