import type { CardData } from '../types.ts'
import { factsSvg } from './facts.ts'
import { pixelSvg } from './pixel.ts'
import { receiptSvg } from './receipt.ts'
import type { CardEnv } from './svg.ts'

export type Card = { id: string; name: string; draw: (data: CardData, env: CardEnv) => string }

/** Every card, in the order the page shows them. The first is the default. */
export const CARDS: Card[] = [
  { id: 'receipt', name: 'Receipt', draw: receiptSvg },
  { id: 'facts', name: 'Facts', draw: factsSvg },
  { id: 'pixel', name: 'Pixel', draw: pixelSvg },
]
