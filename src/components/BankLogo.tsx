import { CreditCard } from 'lucide-react';
import type { CardBrandId } from '../types';

interface BankLogoProps {
  brand: CardBrandId;
  size?: number;
}

const CARD_IMAGE_MAP: Partial<Record<CardBrandId, string>> = {
  nubank: 'cards/nubank.jpg',
  mercadopago: 'cards/mercadopago.jpg',
  inter: 'cards/inter.jpg',
  itau: 'cards/itau.jpg',
  bradesco: 'cards/bradesco.jpg',
  santander: 'cards/santander.jpg',
  c6: 'cards/c6.jpg',
  picpay: 'cards/picpay.jpg',
  caixa: 'cards/caixa.jpg',
  btg: 'cards/btg.jpg'
};

export function BankLogo({ brand, size = 18 }: BankLogoProps) {
  const imagePath = CARD_IMAGE_MAP[brand];
  if (imagePath) {
    return (
      <img
        src={`${import.meta.env.BASE_URL}${imagePath}`}
        alt=""
        aria-hidden="true"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          borderRadius: 'inherit',
          transform: 'scale(1.12)',
          display: 'block'
        }}
      />
    );
  }

  return <CreditCard size={size - 2} color="#fff" strokeWidth={2} />;
}
