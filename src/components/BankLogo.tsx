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

  if (brand === 'santander') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12.3 4.2C11.4 6.1 13.6 7.5 13.6 9.5C13.6 10.6 12.7 11.5 12 12.1C11.2 10.9 10.1 10.1 10.1 8.5C10.1 7.6 10.5 6.8 10.9 6.2C8.4 7.7 7 10.2 7 12.7C7 15.8 9.2 18.2 12 18.2C14.8 18.2 17 15.8 17 12.7C17 9.4 14.5 6.7 12.3 4.2Z"
          fill="#fff"
        />
        <path
          d="M5.5 19.2C7.4 20.1 9.6 20.5 12 20.5C14.4 20.5 16.6 20.1 18.5 19.2"
          stroke="#fff"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return <CreditCard size={size - 2} color="#fff" strokeWidth={2} />;
}
