import {
  LayoutDashboard,
  Sunrise,
  CalendarDays,
  Image,
  Radio,
  UsersRound,
  HeartHandshake,
  UserRoundCheck,
  MessagesSquare,
  ShieldCheck,
  CalendarHeart,
  Bell,
  BookOpen,
  ChartNoAxesCombined,
  UserRoundCog,
  Settings2,
  History,
  Lightbulb,
  CircleHelp,
  Layers3,
  UserRound,
} from 'lucide-react'
export const navigation = [
  {
    label: 'Vue d’ensemble',
    items: [
      { label: 'Tableau de bord', to: '/', icon: LayoutDashboard, admin: true },
      {
        label: 'Statistiques',
        to: '/statistiques',
        icon: ChartNoAxesCombined,
        admin: true,
      },
    ],
  },
  {
    label: 'Contenus & publications',
    items: [
      { label: 'Breakfasts', to: '/breakfasts', icon: Sunrise, breakfast: true },
      { label: 'Programmation', to: '/programmation', icon: CalendarDays, breakfast: true },
      { label: 'Médiathèque', to: '/mediatheque', icon: Image, breakfast: true },
      {
        label: 'Diffusion Facebook',
        to: '/diffusion',
        icon: Radio,
        share: true,
      },
      { label: 'Bible & verset du jour', to: '/bible', icon: BookOpen, admin: true },
    ],
  },
  {
    label: 'Vie de la communauté',
    items: [
      { label: 'Membres', to: '/membres', icon: UsersRound, admin: true },
      {
        label: 'Communautés',
        to: '/communautes',
        icon: HeartHandshake,
        community: true,
      },
      {
        label: 'Demandes d’adhésion',
        to: '/adhesions',
        icon: UserRoundCheck,
        community: true,
      },
      {
        label: 'Conversations',
        to: '/conversations',
        icon: MessagesSquare,
        community: true,
      },
      {
        label: 'Modération',
        to: '/moderation',
        icon: ShieldCheck,
        admin: true,
      },
      {
        label: 'Événements',
        to: '/evenements',
        icon: CalendarHeart,
        events: true,
      },
      { label: 'Notifications', to: '/notifications', icon: Bell, admin: true },
    ],
  },
  {
    label: 'Administration',
    items: [
      {
        label: 'Équipe & accès',
        to: '/equipe',
        icon: UserRoundCog,
        admin: true,
      },
      { label: 'Paramètres', to: '/parametres', icon: Settings2, admin: true },
      {
        label: 'Journal d’activité',
        to: '/journal',
        icon: History,
        admin: true,
      },
      {
        label: 'Suggestions',
        to: '/suggestions',
        icon: Lightbulb,
        admin: true,
      },
    ],
  },
]
export const extraPages = [
  { label: 'Mon compte', to: '/mon-compte', icon: UserRound },
  { label: 'Centre d’aide', to: '/aide', icon: CircleHelp },
  { label: 'Modules à venir', to: '/evolutions', icon: Layers3 },
]
export type NavigationItem = {
  label: string
  to: string
  icon: typeof LayoutDashboard
  admin?: boolean
  community?: boolean
  breakfast?: boolean
  share?: boolean
  events?: boolean
}
export const allPages: NavigationItem[] = [
  ...navigation.flatMap<NavigationItem>((group) => group.items),
  ...extraPages,
]
