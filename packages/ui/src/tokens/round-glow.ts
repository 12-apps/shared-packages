import { roleHalo, type PaintedRole } from './role-paint';

/** A round glow behind a part: the role's halo at its centre, gone at 70% of the way out. Decoration. */
export const roundGlow = (role: PaintedRole, strength: number): string => `radial-gradient(circle, ${roleHalo(role, strength)} 0%, transparent 70%)`;
