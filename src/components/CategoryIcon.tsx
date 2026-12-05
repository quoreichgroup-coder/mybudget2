import {
  Briefcase,
  Car,
  Coffee,
  Dumbbell,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  MoreHorizontal,
  Music,
  PiggyBank,
  Plane,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Users,
  Utensils,
  Wallet,
  Wifi,
  Zap,
} from 'lucide-react';
import { CategoryConfig, CategoryId, CustomIconName } from '../types';

export const CUSTOM_ICON_OPTIONS: { id: CustomIconName; labelFr: string; labelEn: string }[] = [
  { id: 'shopping', labelFr: 'Shopping', labelEn: 'Shopping' },
  { id: 'coffee', labelFr: 'Café / Repas', labelEn: 'Coffee / Meals' },
  { id: 'phone', labelFr: 'Téléphone', labelEn: 'Phone' },
  { id: 'wifi', labelFr: 'Internet', labelEn: 'Internet' },
  { id: 'zap', labelFr: 'Électricité / Eau', labelEn: 'Utilities' },
  { id: 'users', labelFr: 'Tontine / Famille', labelEn: 'Family / Group' },
  { id: 'piggy', labelFr: 'Épargne', labelEn: 'Savings' },
  { id: 'plane', labelFr: 'Voyage', labelEn: 'Travel' },
  { id: 'music', labelFr: 'Abonnement', labelEn: 'Subscription' },
  { id: 'dumbbell', labelFr: 'Sport', labelEn: 'Fitness' },
  { id: 'car', labelFr: 'Transport', labelEn: 'Transport' },
  { id: 'home', labelFr: 'Maison', labelEn: 'Home' },
  { id: 'briefcase', labelFr: 'Travail', labelEn: 'Work' },
  { id: 'store', labelFr: 'Boutique', labelEn: 'Shop' },
  { id: 'gift', labelFr: 'Cadeau', labelEn: 'Gift' },
  { id: 'sparkles', labelFr: 'Projet', labelEn: 'Project' },
];

export const CUSTOM_COLOR_OPTIONS = [
  '#0F3D91',
  '#1D4ED8',
  '#0284C7',
  '#059669',
  '#EA580C',
  '#F97316',
  '#D97706',
  '#7C3AED',
  '#DB2777',
  '#475569',
];

export function IconByName({
  name,
  className = 'w-4 h-4',
}: {
  name?: CustomIconName;
  className?: string;
}) {
  switch (name) {
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'laptop':
      return <Laptop className={className} />;
    case 'store':
      return <Store className={className} />;
    case 'gift':
      return <Gift className={className} />;
    case 'wallet':
      return <Wallet className={className} />;
    case 'utensils':
      return <Utensils className={className} />;
    case 'car':
      return <Car className={className} />;
    case 'home':
      return <Home className={className} />;
    case 'heart':
      return <HeartPulse className={className} />;
    case 'graduation':
      return <GraduationCap className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'phone':
      return <Smartphone className={className} />;
    case 'wifi':
      return <Wifi className={className} />;
    case 'shopping':
      return <ShoppingBag className={className} />;
    case 'coffee':
      return <Coffee className={className} />;
    case 'plane':
      return <Plane className={className} />;
    case 'piggy':
      return <PiggyBank className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'music':
      return <Music className={className} />;
    case 'dumbbell':
      return <Dumbbell className={className} />;
    case 'more':
    default:
      return <MoreHorizontal className={className} />;
  }
}

interface CategoryIconProps {
  category: CategoryId;
  customCategories?: CategoryConfig[];
  className?: string;
}

export function CategoryIcon({
  category,
  customCategories = [],
  className = 'w-4 h-4',
}: CategoryIconProps) {
  const custom = customCategories.find((c) => c.id === category);
  if (custom?.icon) {
    return <IconByName name={custom.icon} className={className} />;
  }

  switch (category) {
    case 'salary':
      return <Briefcase className={className} />;
    case 'freelance':
      return <Laptop className={className} />;
    case 'business':
      return <Store className={className} />;
    case 'gift':
      return <Gift className={className} />;
    case 'other_income':
      return <Wallet className={className} />;
    case 'food':
      return <Utensils className={className} />;
    case 'transport':
      return <Car className={className} />;
    case 'housing':
      return <Home className={className} />;
    case 'health':
      return <HeartPulse className={className} />;
    case 'education':
      return <GraduationCap className={className} />;
    case 'leisure':
      return <Sparkles className={className} />;
    case 'other_expense':
    default:
      return <MoreHorizontal className={className} />;
  }
}
