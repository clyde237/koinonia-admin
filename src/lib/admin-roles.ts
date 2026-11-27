export const assignableRoles = ['breakfast_editor', 'community_admin', 'community_animator', 'administrator'] as const
export type AssignableRole = typeof assignableRoles[number]
export type AdminRole = 'owner' | AssignableRole

export const roleLabels: Record<AdminRole, string> = {
  owner: 'Responsable de la plateforme',
  administrator: 'Administrateur de plateforme',
  breakfast_editor: 'Responsable Breakfast',
  community_admin: 'Administrateur de communauté',
  community_animator: 'Animateur de communauté',
}

export const roleDescriptions: Record<AssignableRole, string> = {
  breakfast_editor: 'Rédige, publie et programme les Breakfasts. Prépare leur diffusion sur les réseaux sociaux.',
  community_admin: 'Configure les communautés affectées, gère leurs membres, leurs modérateurs et leurs événements.',
  community_animator: 'Anime les échanges, traite les adhésions et gère les événements des communautés affectées.',
  administrator: 'Accède à tous les modules et peut créer des comptes administratifs.',
}

export function isCommunityRole(role: AdminRole) {
  return role === 'community_admin' || role === 'community_animator'
}
