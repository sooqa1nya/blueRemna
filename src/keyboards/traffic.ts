import { CallbackData, InlineKeyboard } from 'gramio';
import { TRAFFIC_PACKS } from '../utils/traffic-fields.js';
import { backKeyboard } from './other.js';


export const trafficPackData = new CallbackData('tr_pack')
    .number('gb');
export const trafficPayData = new CallbackData('tr_pay')
    .number('gb')
    .string('method');
export const trafficCheckData = new CallbackData('tr_check')
    .number('paymentId');

export const trafficPacksKeyboard = () => {
    const keyboard = new InlineKeyboard().columns(1);
    for (const [gb, price] of Object.entries(TRAFFIC_PACKS)) {
        keyboard.text(`${gb} ГБ — ${price}₽`, trafficPackData.pack({ gb: Number(gb) }));
    }
    return keyboard.combine(backKeyboard('user_sub'));
};

export const trafficPaymentMethodKeyboard = (gb: number, refBalance: number) =>
    new InlineKeyboard()
        .columns(1)
        .text('СБП', trafficPayData.pack({ gb, method: 'sbp' }), { icon_custom_emoji_id: '5447186509029452373' })
        .text('CryptoBot', trafficPayData.pack({ gb, method: 'cb' }), { icon_custom_emoji_id: '5361914370068613491' })
        .text('Stars', trafficPayData.pack({ gb, method: 'stars' }), { icon_custom_emoji_id: '5321485469249198987' })
        .addIf(refBalance >= TRAFFIC_PACKS[gb], InlineKeyboard.text(`Баланс бота (${refBalance} ₽)`, trafficPayData.pack({ gb, method: 'ref' }), { icon_custom_emoji_id: '5357080225463149588' }))
        .combine(backKeyboard('buy_traffic'));

export const trafficInvoiceKeyboard = (paymentId: number, invoiceUrl: string) =>
    new InlineKeyboard()
        .url('Оплатить', invoiceUrl, { style: 'primary', icon_custom_emoji_id: '5280954842129414223' })
        .row()
        .text('Проверить оплату', trafficCheckData.pack({ paymentId }), { style: 'success', icon_custom_emoji_id: '5280869260611073169' })
        .row()
        .combine(backKeyboard('buy_traffic'));
