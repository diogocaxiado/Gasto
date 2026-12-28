import {
  AlertCircle,
  ArrowUpCircle,
  Briefcase,
  CalendarClock,
  Car,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  Pill,
  Receipt,
  Repeat,
  RotateCcw,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Utensils,
  Wifi,
  Zap
} from 'lucide-react';
import type { EntryType } from '../types';

interface CategoryIconProps {
  type: EntryType;
  category: string;
  size?: number;
}

export function CategoryIcon({ type, category, size = 16 }: CategoryIconProps) {
  switch (category) {
    // Entradas
    case 'Salário':
      return <Briefcase size={size} />;
    case 'VR':
    case 'VR / VT':
      return <Utensils size={size} />;
    case 'Freelance':
      return <Laptop size={size} />;
    case 'Renda Extra':
      return <TrendingUp size={size} />;
    case 'Reembolso':
      return <RotateCcw size={size} />;

    // Mensais
    case 'Assinatura / Plano':
      return <Repeat size={size} />;
    case 'Moradia':
      return <Home size={size} />;
    case 'Internet / Celular':
      return <Wifi size={size} />;
    case 'Energia / Água':
      return <Zap size={size} />;
    case 'Academia / Saúde':
      return <HeartPulse size={size} />;
    case 'Educação':
      return <GraduationCap size={size} />;

    // Ocasionais
    case 'Mercado':
      return <ShoppingCart size={size} />;
    case 'Alimentação / Lazer':
      return <Utensils size={size} />;
    case 'Farmácia':
      return <Pill size={size} />;
    case 'Compras':
      return <ShoppingBag size={size} />;
    case 'Roupas':
      return <Shirt size={size} />;
    case 'Transporte':
    case 'Transporte / Uber':
      return <Car size={size} />;
    case 'Presentes':
      return <Gift size={size} />;
    case 'Imprevistos':
      return <AlertCircle size={size} />;

    default:
      if (type === 'income') return <ArrowUpCircle size={size} />;
      if (type === 'monthly') return <CalendarClock size={size} />;
      return <Receipt size={size} />;
  }
}
