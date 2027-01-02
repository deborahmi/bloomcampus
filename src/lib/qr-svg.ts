import 'server-only'
import QRCode from 'qrcode'

// The QR picture as a small piece of drawing code, black on white, ready to place on a card.
export async function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
}
